import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import session from "express-session";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import router from "./routes";
import { logger } from "./lib/logger";
import { getDevUserFromRequest } from "./lib/devAuthTokens";
import { WebhookHandlers } from "./stripe/webhookHandlers";
import { recordCommissionForInvoice } from "./routes/affiliates";
import { recordWebhookHeartbeat } from "./lib/credits";
import clerkWebhookRouter from "./routes/webhooks";
import { adminSettings } from "./lib/adminSettings";
import { isAdminEmail } from "./lib/admin";
import { sessionCookieOptions } from "./lib/sessionCookie";
import { createModelsWebhookHandler } from "./lib/modelsWebhook";

/** Paths that bypass the maintenance-mode gate so admins can still sign in. */
const MAINTENANCE_EXEMPT = ["/api/auth/", "/api/admin/", "/api/__clerk/", "/api/webhooks/", "/api/stripe/webhook", "/api/models/webhook"];

declare module "express-session" {
  interface SessionData {
    userId: string;
    user: { id: string; name: string; email: string; plan: string; avatar: string | null };
  }
}

const app: Express = express();

// Required so express-session sees requests as secure when TLS is terminated
// by Replit's reverse proxy in front of this server.
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

// Clerk proxy must come before body parsers (streams raw bytes)
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

// Clerk webhook — registered before body parsers so Svix gets the raw Buffer
app.use(
  "/api/webhooks/clerk",
  express.raw({ type: "*/*" }),
  clerkWebhookRouter,
);

// Stripe webhook route MUST be registered before express.json() so the body
// arrives as a raw Buffer (required for signature verification)
app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature = req.headers["stripe-signature"];
    if (!signature) {
      res.status(400).json({ error: "Missing stripe-signature" });
      return;
    }
    // Step 1: signature verification only — returns 400 on failure.
    // Kept separate from processWebhook (sync) so the heartbeat can be written
    // immediately after a verified delivery regardless of sync/business errors.
    const sig = Array.isArray(signature) ? signature[0] : signature;
    try {
      await WebhookHandlers.verifySignature(req.body as Buffer, sig);
    } catch (verifyErr: unknown) {
      const msg = verifyErr instanceof Error ? verifyErr.message : String(verifyErr);
      req.log.warn({ stage: "signature_verification", err: msg }, "Stripe webhook rejected");
      res.status(400).json({ error: "Invalid Stripe webhook signature" });
      return;
    }

    let payload: {
      id?: string;
      type?: string;
      data?: { object?: Record<string, unknown> };
    };
    try {
      payload = JSON.parse((req.body as Buffer).toString()) as typeof payload;
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("Stripe webhook payload must be a JSON object");
      }
    } catch (parseErr: unknown) {
      req.log.warn(
        { stage: "payload_parse", err: parseErr instanceof Error ? parseErr.message : String(parseErr) },
        "Stripe webhook rejected malformed JSON payload",
      );
      res.status(400).json({ error: "Malformed Stripe webhook payload" });
      return;
    }

    // Signature verified — record delivery heartbeat immediately so the health
    // monitor sees this delivery even if sync or business-logic processing fails.
    await recordWebhookHeartbeat().catch((err) =>
      req.log.warn({ err }, "Stripe webhook heartbeat write failed (non-fatal)"),
    );

    // Step 2: stripe-replit-sync processes and stores the event — returns 500
    // on failure so Stripe retries. Signature is re-verified internally by the
    // sync library; that is safe because the timestamp tolerance window is wide.
    try {
      await WebhookHandlers.processWebhook(req.body as Buffer, sig);
    } catch (syncErr: unknown) {
      req.log.error(
        {
          eventId: payload.id,
          eventType: payload.type,
          stage: "stripe_sync",
          err: syncErr instanceof Error ? syncErr.message : String(syncErr),
        },
        "Stripe webhook sync processing failed — returning 500 for Stripe retry",
      );
      res.status(500).json({ error: "Internal error processing webhook" });
      return;
    }

    // Step 3: custom business logic. Expected ordering/missing-record cases are
    // handled as deferred reconciliation by the handlers; unexpected DB failures
    // remain 500 so a signed event is retried rather than losing billing effects.
    try {
      // Defensive: stripe-replit-sync syncs the *invoice* for these events but
      // not the subscription. If the subscription row is missing (e.g. webhook
      // reconfigured after subscriptions were created), proactively fetch and
      // upsert it so future deliveries hit getSubscription locally. Non-fatal.
      if (payload.type === "invoice.payment_succeeded" || payload.type === "invoice.paid") {
        const invObj = payload.data?.object as { subscription?: string } | undefined;
        const subscriptionId = invObj?.subscription;
        if (subscriptionId) {
          try {
            const { storage: stripeStorage } = await import("./stripe/storage");
            const existing = await stripeStorage.getSubscription(subscriptionId);
            if (!existing) {
              const stripe = await (await import("./stripe/stripeClient")).getUncachableStripeClient();
              const stripeSub = await stripe.subscriptions.retrieve(subscriptionId, {
                expand: ["items.data.price"],
              });
              const { getPlanNameFromPriceId } = await import("./stripe/priceConfig");
              let planName = "";
              for (const item of stripeSub.items.data) {
                const pid = typeof item.price === "object" ? item.price.id : item.price;
                const derived = pid ? getPlanNameFromPriceId(pid) : null;
                if (derived) { planName = derived; break; }
              }
              await stripeStorage.upsertSubscription(
                subscriptionId,
                stripeSub as unknown as Record<string, unknown>,
                planName,
              );
              req.log.info({ subscriptionId, planName }, "Stripe webhook: proactively upserted missing subscription row");
            }
          } catch (upsertErr) {
            req.log.warn({ err: upsertErr, subscriptionId }, "Stripe webhook: proactive subscription upsert failed (non-fatal)");
          }
        }
      }

        // invoice.payment_succeeded is the canonical event for subscription renewals;
        // invoice.paid is kept for backwards compatibility with older Stripe integrations.
        if (payload.type === "invoice.payment_succeeded" || payload.type === "invoice.paid") {
          const invoice = payload.data?.object as {
            id?: string;
            customer?: string;
            amount_paid?: number;
            currency?: string;
            period_start?: number;
            period_end?: number;
            subscription?: string;
            subscription_details?: { metadata?: Record<string, string> };
          } | undefined;

          if (invoice?.id && invoice.customer) {
            // Credit allotment + welcome bonus + referral bonus (errors propagate → 500 → Stripe retries)
            let subCreatedAt: number | undefined;
            if (invoice.subscription) {
              try {
                const { storage: stripeStorage } = await import("./stripe/storage");
                const sub = await stripeStorage.getSubscription(invoice.subscription);
                subCreatedAt = sub ? Number((sub as any).created ?? 0) : undefined;
              } catch {
                // non-fatal — proceed without subscriptionCreatedAt
              }
            }
            await WebhookHandlers.handleInvoicePaid(
              (payload as any).id ?? `evt_${Date.now()}`,
              invoice.customer,
              invoice.subscription ?? null,
              invoice.id,
              invoice.amount_paid ?? 0,
              subCreatedAt,
            );

            // Affiliate commission recording
            if (invoice.amount_paid) {
              try {
                const amountDollars = invoice.amount_paid / 100;
                const { db } = await import("@workspace/db");
                const { users } = await import("@workspace/db/schema");
                const { eq } = await import("drizzle-orm");
                const [user] = await db.select().from(users).where(eq(users.stripeCustomerId, invoice.customer)).limit(1);
                if (user) {
                  await recordCommissionForInvoice({
                    referredUserId: user.id,
                    stripeInvoiceId: invoice.id!,
                    revenueAmount: amountDollars,
                    billingPeriodStart: invoice.period_start ? new Date(invoice.period_start * 1000) : undefined,
                    billingPeriodEnd: invoice.period_end ? new Date(invoice.period_end * 1000) : undefined,
                  });
                }
              } catch (innerErr) {
                req.log.error({ err: innerErr }, "affiliate commission recording failed");
              }
            }
          }
        }

        // customer.subscription.created fires right after checkout; the immediately
        // following invoice.payment_succeeded handles plan activation, so we just
        // acknowledge this event cleanly with a log entry and no further action.
        if (payload.type === "customer.subscription.created") {
          req.log.info({ subscriptionId: (payload.data?.object as any)?.id }, "Stripe webhook: customer.subscription.created acknowledged (no-op)");
        }

        // Plan upgrade: grant prorated credits when a subscription is upgraded
        if (payload.type === "customer.subscription.updated") {
          const sub = payload.data?.object as {
            id?: string;
            customer?: string;
            current_period_start?: number;
            current_period_end?: number;
            items?: { data?: Array<{ price?: { id?: string } }> };
            plan?: { id?: string };
          } | undefined;
          const prevAttr = (payload.data as {
            previous_attributes?: {
              items?: { data?: Array<{ price?: { id?: string } }> };
              plan?: { id?: string };
            };
          } | undefined)?.previous_attributes;
          let decision: "skipped" | "granted" | "rejected" = "skipped";
          let reason = "no_price_change";
          try {
            if (sub?.id && sub.customer) {
              // Missing previous attributes never mean a previous Free tier.
              const newPriceId = sub.items?.data?.[0]?.price?.id ?? sub.plan?.id ?? null;
              const prevPriceId = prevAttr?.items?.data?.[0]?.price?.id ?? prevAttr?.plan?.id ?? null;
              if (prevPriceId && newPriceId && prevPriceId !== newPriceId) {
                const { PRICE_ID_TO_PLAN_NAME, getPaidAllotmentForPlan } = await import("./stripe/priceConfig");
                const newPlanName = PRICE_ID_TO_PLAN_NAME[newPriceId] ?? null;
                const prevPlanName = PRICE_ID_TO_PLAN_NAME[prevPriceId] ?? null;
                if (!prevPlanName || !newPlanName) {
                  decision = "rejected";
                  reason = "unknown_price";
                } else if (
                  prevPriceId && newPriceId && prevPriceId !== newPriceId &&
                  prevPlanName && newPlanName &&
                  getPaidAllotmentForPlan(newPlanName) > getPaidAllotmentForPlan(prevPlanName)
                ) {
                  reason = "handler_failed";
                  // Errors still propagate → existing business_dispatch 500 → retry.
                  const granted = await WebhookHandlers.handleSubscriptionUpdated(
                    payload.id as string,
                    sub.id,
                    newPlanName,
                    sub.current_period_start ?? Math.floor(Date.now() / 1000),
                    sub.current_period_end ?? Math.floor(Date.now() / 1000 + 30 * 86400),
                    prevPlanName,
                    () => {
                      decision = "granted";
                      reason = "higher_allotment";
                    },
                  );
                  decision = granted ? "granted" : "skipped";
                  reason = granted ? "higher_allotment" : "not_granted";
                } else {
                  reason = "non_upgrade";
                }
              }
            } else {
              reason = "missing_subscription";
            }
          } finally {
            // Exactly one decision line; no event/customer/subscription/price IDs.
            req.log.info({ eventType: "customer.subscription.updated", decision, reason },
              "Stripe subscription.updated decision");
          }
        }

        // Semester plan expiry: when a subscription is deleted (cancel_at reached or manual cancel),
        // downgrade the user to Free by clearing their subscription info
        if (payload.type === "customer.subscription.deleted") {
          const sub = payload.data?.object as {
            customer?: string;
            id?: string;
          } | undefined;
          if (sub?.customer) {
            const evtId = (payload as any).id as string;
            try {
              await WebhookHandlers.handleSubscriptionDeleted(evtId, sub.customer);
            } catch (innerErr) {
              req.log.error({ err: innerErr }, "subscription downgrade failed");
            }
          }
        }

        // On checkout completion, sync tierExpiresAt for semester plans
        if (payload.type === "checkout.session.completed") {
          const session = payload.data?.object as {
            id?: string;
            customer?: string;
            subscription?: string;
            mode?: string;
            metadata?: Record<string, string>;
            payment_intent?: string;
          } | undefined;
          if (session?.customer) {
            const isSemester = session.metadata?.billingInterval === "semester";
            const semesterEndTs = session.metadata?.semesterEndTs
              ? Number(session.metadata.semesterEndTs)
              : null;

            if (isSemester && semesterEndTs && session.subscription) {
              const stripe = await (await import("./stripe/stripeClient")).getUncachableStripeClient();
              await stripe.subscriptions.update(session.subscription, {
                cancel_at: semesterEndTs,
              });
            }

            // For one-time payment (credit pack), fetch the line item price
            let lineItemPriceId: string | null = null;
            if (session.mode === "payment" && session.id) {
              try {
                const stripe = await (await import("./stripe/stripeClient")).getUncachableStripeClient();
                const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 1 });
                lineItemPriceId = lineItems.data[0]?.price?.id ?? null;
              } catch {
                // Non-fatal: proceed without line item price (pack won't be credited)
              }
            }

            // Errors propagate → Step 2 catch → 500 → Stripe retries
            const checkoutEvtId = (payload as any).id as string;
            await WebhookHandlers.handleCheckoutCompleted(
              checkoutEvtId,
              session.customer,
              session.subscription ?? null,
              isSemester && semesterEndTs ? semesterEndTs : null,
              session.metadata ?? {},
              session.payment_intent ?? null,
              lineItemPriceId,
            );
          }
        }
    } catch (err: unknown) {
      req.log.error(
        {
          eventId: payload.id,
          eventType: payload.type,
          stage: "business_dispatch",
          err: err instanceof Error ? err.message : String(err),
        },
        "Stripe webhook business logic failed — returning 500 for Stripe retry",
      );
      res.status(500).json({ error: "Internal error processing webhook" });
      return;
    }

    res.status(200).json({ received: true });
  }
);

// Isolated sandbox-only model order webhook. Keep separate from existing
// billing webhooks and register before JSON body parsing for signature checks.
app.post(
  "/api/models/webhook",
  express.raw({ type: "application/json", limit: "1mb" }),
  createModelsWebhookHandler(),
);

app.use(cors({ credentials: true, origin: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET || "bio-sync-dev-secret",
  resave: false,
  saveUninitialized: false,
  // sameSite: "none" + secure is required for the session cookie to survive
  // when this app is embedded cross-origin (e.g. the Canvas iframe preview).
  // Requires `trust proxy` above since TLS is terminated upstream of this app.
  cookie: sessionCookieOptions
}));

// Browsers can block third-party cookies outright when this app is embedded
// cross-origin (e.g. the Canvas iframe preview), regardless of the
// SameSite/Secure attributes above. Dev Login also issues a bearer token
// (see lib/devAuthTokens.ts) that isn't subject to that restriction. Populate
// req.session.user transiently from that token so existing route handlers
// that read req.session.user keep working without per-route changes.
// This hydration is intentionally disabled in production — dev tokens must
// never be accepted on the public deployment.
app.use((req, _res, next) => {
  if (process.env.NODE_ENV !== "production" && !req.session.user) {
    const devUser = getDevUserFromRequest(req);
    if (devUser) {
      req.session.user = devUser;
      req.session.userId = devUser.id;
    }
  }
  next();
});

// Clerk middleware — resolves the publishable key from the request host so the
// same server works across dev and production Clerk custom domains.
app.use(
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

// RFC 8288 Link headers for agent/crawler discovery
app.use((_req, res, next) => {
  res.setHeader(
    "Link",
    '</.well-known/api-catalog>; rel="api-catalog", </llms.txt>; rel="describedby"',
  );
  next();
});

// Maintenance mode gate — returns 503 for non-admin users when enabled.
// Exempt: auth, admin, Clerk proxy, and webhook routes so admins can still log in.
app.use("/api", (req, res, next) => {
  if (!adminSettings.maintenanceMode) { next(); return; }

  const path = req.path;
  if (MAINTENANCE_EXEMPT.some(prefix => path.startsWith(prefix.replace("/api", "")))) {
    next(); return;
  }

  // Allow through if the session user is an admin
  const sessionEmail = (req.session as any)?.user?.email as string | undefined;
  if (isAdminEmail(sessionEmail)) {
    next(); return;
  }

  res.status(503).json({ error: "The platform is currently undergoing maintenance. Please try again shortly." });
});

app.use("/api", router);

export default app;
