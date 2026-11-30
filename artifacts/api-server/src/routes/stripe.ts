import { Router } from "express";
import { getAuth } from "@clerk/express";
import { storage } from "../stripe/storage";
import { stripeService } from "../stripe/stripeService";
import { getUncachableStripeClient } from "../stripe/stripeClient";
import { CREDIT_PACK_PRICE_IDS, MONTHLY_PRICE_IDS, getPaidAllotmentForPlan, getPlanNameFromPriceId } from "../stripe/priceConfig";
import {
  markStripeEventProcessed,
} from "../lib/credits";
import { WebhookHandlers, syncClerkPlan } from "../stripe/webhookHandlers";
import { logger } from "../lib/logger";
import { publicSubscriptionPriceIds } from "../stripe/publicPaidTiers";

const router = Router();

const ALL_PACK_PRICE_IDS = new Set(Object.values(CREDIT_PACK_PRICE_IDS));

router.get("/stripe/plans", async (_req, res) => {
  const publicPrices = new Set([...publicSubscriptionPriceIds(), ...ALL_PACK_PRICE_IDS]);
  try {
    const rows = await storage.listProductsWithPrices();
    if (rows.length > 0) {
      const map = new Map<string, {
        id: string; name: string; description: string;
        metadata: Record<string, string>; prices: unknown[];
      }>();
      for (const row of rows as Record<string, unknown>[]) {
        const pid = row.product_id as string;
        if (!map.has(pid)) {
          map.set(pid, {
            id: pid,
            name: row.product_name as string,
            description: (row.product_description as string) || "",
            metadata: (row.product_metadata as Record<string, string>) || {},
            prices: [],
          });
        }
        if (row.price_id && publicPrices.has(row.price_id as string)) {
          map.get(pid)!.prices.push({
            id: row.price_id,
            unitAmount: row.unit_amount,
            currency: row.currency,
            recurring: row.recurring,
          });
        }
      }
      res.json({ plans: Array.from(map.values()).filter(plan => plan.prices.length > 0) });
      return;
    }
  } catch {
    // fall through to Stripe API
  }

  const stripe = await getUncachableStripeClient();
  const [products, prices] = await Promise.all([
    stripe.products.list({ active: true, limit: 20 }),
    stripe.prices.list({ active: true, limit: 50 }),
  ]);

  const plans = products.data.map(p => ({
    id: p.id,
    name: p.name,
    description: p.description || "",
    metadata: p.metadata,
    prices: prices.data
      .filter(pr => pr.product === p.id && publicPrices.has(pr.id))
      .map(pr => ({
        id: pr.id,
        unitAmount: pr.unit_amount,
        currency: pr.currency,
        recurring: pr.recurring,
      })),
  })).filter(plan => plan.prices.length > 0).sort((a, b) => {
    const pa = (a.prices[0] as { unitAmount?: number })?.unitAmount ?? 0;
    const pb = (b.prices[0] as { unitAmount?: number })?.unitAmount ?? 0;
    return pa - pb;
  });

  res.json({ plans });
});

router.post("/stripe/checkout", async (req, res) => {
  const auth = getAuth(req);
  if (!auth?.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { priceId } = req.body as { priceId?: string };

  if (typeof priceId !== "string" || !priceId) {
    res.status(400).json({ error: "priceId required" });
    return;
  }

  const isPack = ALL_PACK_PRICE_IDS.has(priceId);
  if (!isPack && !publicSubscriptionPriceIds().has(priceId)) {
    res.status(400).json({ error: "This plan is not available for new purchases. Please choose an available plan on Pricing." });
    return;
  }

  try {
    const dbUser = await storage.getUser(auth.userId);
    const customerId = await stripeService.getOrCreateCustomer(auth.userId, dbUser?.email ?? "");

    if (!isPack) {
      const stripe = await getUncachableStripeClient();
      const blockingStatuses = new Set(["active", "trialing", "past_due", "unpaid", "incomplete"]);
      let startingAfter: string | undefined;
      while (true) {
        const page = await stripe.subscriptions.list({
          customer: customerId,
          status: "all",
          limit: 100,
          ...(startingAfter ? { starting_after: startingAfter } : {}),
        });
        // cancel_at_period_end does not make a still-live subscription ended.
        if (page.data.some(subscription => blockingStatuses.has(subscription.status))) {
          res.status(409).json({
            error: "You already have a subscription. Use “Manage subscriptions and invoices” in your account to manage or reactivate it.",
          });
          return;
        }
        if (!page.has_more) break;
        const lastId = page.data.at(-1)?.id;
        if (!lastId || lastId === startingAfter) throw new Error("Stripe subscription pagination could not complete");
        startingAfter = lastId;
      }
    }

    const host = `${req.protocol}://${req.get("host")}`;
    const successUrl = isPack
      ? `${host}/credits?success=1&session_id={CHECKOUT_SESSION_ID}`
      : `${host}/billing/success?session_id={CHECKOUT_SESSION_ID}`;

    const session = await stripeService.createCheckoutSession(
      customerId,
      priceId,
      successUrl,
      `${host}/pricing`,
      { mode: isPack ? "payment" : "subscription" },
    );

    res.json({ url: session.url });
  } catch (err: any) {
    logger.warn({ err: err?.message }, "checkout: billing verification or session creation failed");
    res.status(503).json({ error: "We couldn’t verify billing availability right now. Please try again. No checkout session was opened." });
  }
});

/**
 * POST /api/stripe/confirm-checkout
 *
 * Called by the billing success page on mount with the Stripe session_id from
 * the redirect URL. Verifies payment, grants credits, and syncs Clerk plan —
 * bridging the window between checkout completion and webhook delivery.
 *
 * Idempotent: repeated calls (page refresh, double-tap) are no-ops keyed on
 * the session ID. Returns { plan, creditsGranted, alreadyActivated }.
 */
router.post("/stripe/confirm-checkout", async (req, res) => {
  const auth = getAuth(req);
  if (!auth?.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { sessionId } = req.body as { sessionId?: string };
  if (!sessionId) {
    res.status(400).json({ error: "sessionId required" });
    return;
  }

  // Keep the session event marker for audit, but invoice_credit_grants is the
  // authoritative idempotency boundary for subscription credits.
  const idempotencyKey = `checkout_confirm:${sessionId}`;

  try {
    const stripe = await getUncachableStripeClient();

    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["line_items.data.price"],
    });

    if (session.payment_status !== "paid") {
      res.status(402).json({ error: "Payment not completed" });
      return;
    }

    // Verify the session belongs to this user's customer
    const user = await storage.getUser(auth.userId);
    if (!user?.stripeCustomerId || session.customer !== user.stripeCustomerId) {
      logger.warn(
        { userId: auth.userId, sessionCustomer: session.customer, userCustomer: user?.stripeCustomerId },
        "confirm-checkout: session customer mismatch",
      );
      res.status(403).json({ error: "Session does not belong to this account" });
      return;
    }

    // Derive plan from line items
    let planName: string | null = null;
    for (const item of session.line_items?.data ?? []) {
      const priceId = typeof item.price === "object" ? item.price?.id : item.price;
      if (priceId) {
        planName = getPlanNameFromPriceId(priceId);
        if (planName) break;
      }
    }

    if (!planName) {
      logger.warn({ sessionId }, "confirm-checkout: could not derive plan from line items");
      res.status(422).json({ error: "Could not determine plan from session" });
      return;
    }

    const subscriptionId = typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id;
    if (!subscriptionId) {
      res.status(409).json({ error: "Subscription invoice is not available yet; please retry." });
      return;
    }

    const paidInvoices = await stripe.invoices.list({
      subscription: subscriptionId,
      status: "paid",
      limit: 100,
    });
    let creditsGranted = 0;
    let alreadyActivated = true;
    for (const invoice of paidInvoices.data) {
      if (!invoice.id || invoice.subscription !== subscriptionId) continue;
      const outcome = await WebhookHandlers.reconcileInvoiceCredit({
        eventId: idempotencyKey,
        customerId: user.stripeCustomerId,
        subscriptionId,
        invoiceId: invoice.id,
        amountPaid: invoice.amount_paid ?? 0,
      });
      if (outcome.outcome === "granted") {
        creditsGranted += outcome.creditsGranted ?? getPaidAllotmentForPlan(planName);
        alreadyActivated = false;
      }
    }
    await syncClerkPlan(auth.userId, planName);
    await markStripeEventProcessed(idempotencyKey);

    logger.info({ userId: auth.userId, planName, invoiceCount: paidInvoices.data.length }, "confirm-checkout: plan activated");
    res.json({ plan: planName, creditsGranted, alreadyActivated });
  } catch (err: any) {
    logger.error({ err: err?.message, sessionId, userId: auth.userId }, "confirm-checkout: error");
    res.status(500).json({ error: "Failed to confirm checkout" });
  }
});

router.post("/stripe/portal", async (req, res) => {
  const auth = getAuth(req);
  if (!auth?.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const user = await storage.getUser(auth.userId);
  if (!user?.stripeCustomerId) {
    res.status(400).json({ error: "No Stripe customer found" });
    return;
  }

  const host = `${req.protocol}://${req.get("host")}`;
  const portalSession = await stripeService.createCustomerPortalSession(
    user.stripeCustomerId,
    `${host}/account`
  );

  res.json({ url: portalSession.url });
});

router.get("/stripe/subscription", async (req, res) => {
  const auth = getAuth(req);
  if (!auth?.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const user = await storage.getUser(auth.userId);
  if (!user?.stripeSubscriptionId) {
    res.json({ subscription: null, plan: "free" });
    return;
  }

  const subscription = await storage.getSubscription(user.stripeSubscriptionId);
  res.json({
    subscription,
    plan: subscription ? "subscribed" : "free",
    tierExpiresAt: user.tierExpiresAt ?? null,
  });
});

export default router;
