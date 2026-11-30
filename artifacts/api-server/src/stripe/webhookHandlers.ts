import { getStripeSync, getUncachableStripeClient } from "./stripeClient";
import { storage } from "./storage";
import { logger } from "../lib/logger";
import {
  addCredits,
  grantInvoiceCreditsAtomically,
  claimInvoiceReconciliation,
  enqueueInvoiceReconciliation,
  failInvoiceReconciliation,
  isStripeEventProcessed,
  markStripeEventProcessed,
  hasReceivedPaidCredits,
  deductGraceDebt,
  resolveInvoiceReconciliation,
  WELCOME_BONUSES,
  REFERRAL_BONUS_CREDITS,
  ensureUserCredits,
} from "../lib/credits";
import { getPaidAllotmentForPlan, getPlanNameFromPriceId, PACK_PRICE_IDS_TO_CREDITS, TIER_MONTHLY_PRICES } from "./priceConfig";
import { db, users } from "@workspace/db";
import { sql } from "drizzle-orm";
import { referralCommissions } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { clerkClient } from "@clerk/express";
import type { GrantInvoiceCreditsResult } from "../lib/credits";

/**
 * Sync a user's plan into Clerk publicMetadata so the frontend reads the
 * correct tier on the next page load. Wrapped in try/catch so a Clerk API
 * hiccup never breaks the webhook — Stripe must always receive 200.
 *
 * Retries up to 2 times with exponential backoff (500 ms, 1 000 ms) before
 * giving up. A permanent failure is recorded via the `clerk_plan_sync_failure`
 * structured-log field so it is queryable from the admin dashboard without
 * requiring anyone to grep plain-text logs.
 */
export async function syncClerkPlan(
  userId: string,
  plan: string,
  _delayFn: (ms: number) => Promise<void> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<{ success: boolean }> {
  const MAX_ATTEMPTS = 3; // 1 initial + 2 retries
  let lastErr: any;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await clerkClient.users.updateUser(userId, { publicMetadata: { plan } });
      logger.info({ userId, plan }, "syncClerkPlan: publicMetadata.plan updated");
      // Clear any previously-recorded failure flag so the admin dashboard
      // no longer shows this user as needing attention.
      try {
        await db.update(users).set({ clerkSyncFailedAt: null }).where(eq(users.id, userId));
      } catch (clearErr: any) {
        logger.warn({ userId, err: clearErr?.message }, "syncClerkPlan: failed to clear clerkSyncFailedAt flag (non-fatal)");
      }
      return { success: true };
    } catch (err: any) {
      lastErr = err;
      if (attempt < MAX_ATTEMPTS) {
        const delayMs = 500 * Math.pow(2, attempt - 1); // 500 ms → 1 000 ms
        logger.warn(
          { userId, plan, attempt, err: err?.message },
          `syncClerkPlan: attempt ${attempt} failed, retrying in ${delayMs}ms`,
        );
        await _delayFn(delayMs);
      }
    }
  }

  // All attempts exhausted — record a named failure counter so the admin
  // dashboard (and any log-based alerting) can surface stuck-on-Free users.
  logger.error(
    { userId, plan, err: lastErr?.message, clerk_plan_sync_failure: 1 },
    "syncClerkPlan: all attempts failed — Clerk metadata not updated (non-fatal)",
  );

  // Persist the failure timestamp to the DB so the admin dashboard can query
  // it directly without log scraping. A subsequent successful sync will clear
  // this flag via the success branch above.
  try {
    await db.update(users).set({ clerkSyncFailedAt: new Date() }).where(eq(users.id, userId));
  } catch (flagErr: any) {
    logger.warn({ userId, err: flagErr?.message }, "syncClerkPlan: failed to record clerkSyncFailedAt flag (non-fatal)");
  }

  return { success: false };
}

export class WebhookHandlers {
  /**
   * Verifies the Stripe webhook signature without performing any event
   * processing or database writes. Throws if the signature is invalid or the
   * webhook secret is not configured.
   *
   * Call this first in the webhook route. On success, record the delivery
   * heartbeat immediately, then call processWebhook for full sync so that a
   * valid delivery is always acknowledged even if downstream processing fails.
   */
  static async verifySignature(payload: Buffer, signature: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        "STRIPE WEBHOOK ERROR: Payload must be a Buffer. " +
        "Received type: " + typeof payload + ". " +
        "FIX: Ensure webhook route is registered BEFORE app.use(express.json())."
      );
    }

    const { getStripeCredentials } = await import("./stripeClient");
    const { secretKey, webhookSecret } = await getStripeCredentials();

    if (!webhookSecret) {
      throw new Error(
        "STRIPE_WEBHOOK_SECRET is not configured — cannot verify webhook signature.",
      );
    }

    const Stripe = (await import("stripe")).default;
    const stripe = new Stripe(secretKey);
    // constructEventAsync throws SignatureVerificationError on mismatch
    await stripe.webhooks.constructEventAsync(payload, signature, webhookSecret);
  }

  static async processWebhook(payload: Buffer, signature: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        "STRIPE WEBHOOK ERROR: Payload must be a Buffer. " +
        "Received type: " + typeof payload + ". " +
        "This usually means express.json() parsed the body before reaching this handler. " +
        "FIX: Ensure webhook route is registered BEFORE app.use(express.json())."
      );
    }

    const sync = await getStripeSync();
    await sync.processWebhook(payload, signature);
  }

  static async handleSubscriptionDeleted(eventId: string, customerId: string): Promise<void> {
    try {
      if (await isStripeEventProcessed(eventId)) {
        logger.info({ eventId }, "credits: stripe event already processed, skipping");
        return;
      }
      const user = await storage.getUserByStripeCustomerId(customerId);
      if (user) {
        await storage.clearUserSubscription(user.id);
        await syncClerkPlan(user.id, "free");
      }
      await markStripeEventProcessed(eventId);
    } catch (err: any) {
      logger.error({ err: err?.message, eventId }, "handleSubscriptionDeleted error");
      throw err;
    }
  }

  static async handleCheckoutCompleted(
    eventId: string,
    customerId: string,
    subscriptionId: string | null,
    cancelAt: number | null,
    sessionMetadata?: Record<string, string>,
    paymentIntent?: string | null,
    lineItemPriceId?: string | null,
  ): Promise<void> {
    try {
      if (await isStripeEventProcessed(eventId)) {
        logger.info({ eventId }, "credits: stripe event already processed, skipping");
        return;
      }

      const user = await storage.getUserByStripeCustomerId(customerId);
      if (!user) return;

      const update: Parameters<typeof storage.updateUserStripeInfo>[1] = {};
      if (subscriptionId) update.stripeSubscriptionId = subscriptionId;
      if (cancelAt) update.tierExpiresAt = new Date(cancelAt * 1000);

      if (Object.keys(update).length > 0) {
        await storage.updateUserStripeInfo(user.id, update);
      }

      if (!subscriptionId && lineItemPriceId) {
        const packCredits = PACK_PRICE_IDS_TO_CREDITS[lineItemPriceId];
        if (packCredits && packCredits > 0) {
          // Apply credits BEFORE marking processed so retries work on failure.
          // The outer eventId guard above already ensures we only run once per event;
          // the inner packEventId guard is retained for defence-in-depth.
          await ensureUserCredits(user.id);
          const netCredits = await deductGraceDebt(user.id, packCredits);
          if (netCredits > 0) {
            await addCredits(user.id, netCredits, "pack_purchase", false, {
              priceId: lineItemPriceId,
              packCredits,
              graceDebtRepaid: packCredits - netCredits,
            });
          }
          logger.info({ userId: user.id, packCredits, netCredits }, "credits: pack purchase applied");
        }
      }

      // Mark the full checkout event processed only after all work succeeds.
      await markStripeEventProcessed(eventId);
    } catch (err: any) {
      logger.error({ err: err?.message, eventId }, "handleCheckoutCompleted error");
      throw err;
    }
  }

  static async handleInvoicePaid(
    eventId: string,
    customerId: string,
    subscriptionId: string | null,
    invoiceId: string,
    amountPaid: number,
    subscriptionCreatedAt?: number,
  ): Promise<void> {
    try {
      if (!subscriptionId) {
        // One-time invoices and older Stripe invoice shapes may not have a
        // subscription. They are valid Stripe events but are not eligible for
        // subscription allotment credits.
        logger.info(
          { eventId, invoiceId, stage: "invoice_subscription_lookup" },
          "handleInvoicePaid: invoice has no subscription; skipping subscription credits",
        );
        return;
      }

      const result = await WebhookHandlers.reconcileInvoiceCredit({
        eventId,
        customerId,
        subscriptionId,
        invoiceId,
        amountPaid,
        subscriptionCreatedAt,
      });

      logger.info({ eventId, invoiceId, outcome: result.outcome }, "handleInvoicePaid: complete");
    } catch (err: any) {
      logger.error({ err: err?.message, eventId, invoiceId }, "handleInvoicePaid error");
      throw err;
    }
  }

  /**
   * Resolves and grants one subscription invoice. Missing local records are
   * written to the durable queue before throwing, so the webhook remains
   * retryable and startup reconciliation can recover it if Stripe stops retrying.
   */
  static async reconcileInvoiceCredit(input: {
    eventId?: string;
    customerId: string;
    subscriptionId: string;
    invoiceId: string;
    amountPaid: number;
    subscriptionCreatedAt?: number;
  }): Promise<{
    outcome: 'granted' | 'already_granted' | 'skipped';
    reason?: string;
    creditsGranted?: number;
  }> {
    const user = await storage.getUserByStripeCustomerId(input.customerId);
    if (!user) {
      const reason = "local user is not reconciled";
      await enqueueInvoiceReconciliation(input, reason);
      logger.warn(
        { eventId: input.eventId, invoiceId: input.invoiceId, customerId: input.customerId, stage: "invoice_user_lookup" },
        "invoice credit deferred: local user is not reconciled",
      );
      throw new Error(`Invoice ${input.invoiceId} deferred: ${reason}`);
    }

    // invoice_credit_grants.invoice_id is the uniqueness gate shared by live
    // webhook, admin recovery, queue retry, and startup reconciliation.
    const result = await WebhookHandlers._performCreditGrant(
      user.id,
      input.subscriptionId,
      input.invoiceId,
      input.amountPaid,
      input.subscriptionCreatedAt,
    );

    if (result.outcome === "skipped") {
      const reason = result.reason ?? "invoice credit grant could not be resolved";
      await enqueueInvoiceReconciliation(input, reason);
      logger.warn(
        { eventId: input.eventId, invoiceId: input.invoiceId, subscriptionId: input.subscriptionId, reason },
        "invoice credit deferred: reconciliation required",
      );
      throw new Error(`Invoice ${input.invoiceId} deferred: ${reason}`);
    }

    return result;
  }

  /**
   * Drains retryable invoice work. A stale processing lease is reclaimable, and
   * the invoice grant primary key makes concurrent drains safe.
   */
  static async reconcileQueuedInvoiceCredits(limit = 100): Promise<{
    resolved: number;
    failed: number;
  }> {
    let resolved = 0;
    let failed = 0;

    for (let i = 0; i < limit; i++) {
      const job = await claimInvoiceReconciliation();
      if (!job) break;

      try {
        const result = await WebhookHandlers.reconcileInvoiceCredit({
          eventId: job.eventId ?? `reconciliation:${job.invoiceId}`,
          customerId: job.customerId,
          subscriptionId: job.subscriptionId,
          invoiceId: job.invoiceId,
          amountPaid: job.amountPaid,
        });
        if (result.outcome === "skipped") {
          throw new Error(result.reason ?? "invoice credit grant skipped");
        }
        await resolveInvoiceReconciliation(job.invoiceId);
        resolved++;
      } catch (err: any) {
        failed++;
        await failInvoiceReconciliation(
          job.invoiceId,
          err?.message ?? "invoice reconciliation failed",
          job.attempts,
        );
        logger.warn(
          { invoiceId: job.invoiceId, attempts: job.attempts, err: err?.message },
          "invoice reconciliation retry scheduled",
        );
      }
    }

    return { resolved, failed };
  }

  /**
   * Resolves the plan name for an invoice's subscription and delegates all
   * credit writes to grantInvoiceCreditsAtomically — a single pool transaction
   * that uses invoice_credit_grants (PRIMARY KEY on invoice_id) as the
   * DB-enforced uniqueness gate.
   *
   * Returns `{ outcome: 'granted' }` when credits were newly applied,
   * `{ outcome: 'already_granted' }` when idempotent replay was detected, or
   * `{ outcome: 'skipped', reason }` when no allotment applies.
   *
   * Post-transaction side effects (Clerk plan sync, referral bonus, commission)
   * run only on a fresh grant and are non-fatal so a failure there cannot
   * prevent credits from being durably recorded.
   */
  static async _performCreditGrant(
    userId: string,
    subscriptionId: string,
    invoiceId: string,
    amountPaid: number,
    subscriptionCreatedAt?: number,
  ): Promise<{ outcome: 'granted' | 'already_granted' | 'skipped'; reason?: string }> {
    // ── Plan name resolution (read-only, outside transaction) ─────────────────
    const sub = await storage.getSubscription(subscriptionId);
    if (!sub) {
      logger.warn(
        { subscriptionId, invoiceId },
        "_performCreditGrant: subscription row absent — falling back to Stripe API plan lookup",
      );
    }

    const meta = ((sub as any)?.metadata ?? {}) as Record<string, string>;
    let planName: string | null = meta.planName ?? null;

    if (!planName) {
      try {
        const stripe = await getUncachableStripeClient();
        const stripeSub = await stripe.subscriptions.retrieve(subscriptionId, {
          expand: ["items.data.price"],
        });
        for (const item of stripeSub.items.data) {
          const pid = typeof item.price === "object" ? item.price.id : item.price;
          const derived = pid ? getPlanNameFromPriceId(pid) : null;
          if (derived) { planName = derived; break; }
        }
      } catch (lookupErr: any) {
        logger.warn({ subscriptionId, err: lookupErr?.message }, "_performCreditGrant: price ID lookup failed");
      }
    }

    if (!planName) {
      logger.warn({ subscriptionId }, "_performCreditGrant: could not determine plan name, skipping");
      return { outcome: 'skipped', reason: 'plan_not_resolved' };
    }

    const allotment = getPaidAllotmentForPlan(planName);
    if (allotment <= 0) {
      return { outcome: 'skipped', reason: 'no_allotment' };
    }

    const bonus = WELCOME_BONUSES[planName] ?? 0;

    // ── Atomic credit grant ────────────────────────────────────────────────────
    // All DB writes happen in one pool transaction keyed on invoice_id PRIMARY KEY.
    // Concurrent or repeated calls (different event types, backfill + webhook,
    // crash + retry) all compete on the same row and only one commits.
    const grantResult = await grantInvoiceCreditsAtomically({
      invoiceId, userId, planName, allotment, bonus,
    });

    if (!grantResult.granted) {
      logger.info({ userId, invoiceId }, "credits: invoice already granted, skipping");
      return { outcome: 'already_granted' };
    }

    logger.info(
      { userId, planName, allotment, netCredits: grantResult.netCredits, welcomeBonus: grantResult.welcomeBonus },
      "credits: invoice credit grant committed",
    );

    // ── Post-transaction side effects ─────────────────────────────────────────
    // Run only after the transaction commits.  All are non-fatal: a transient
    // failure here cannot prevent credits from being durably recorded.
    await syncClerkPlan(userId, planName);

    const isNewSubscription = subscriptionCreatedAt
      && (Date.now() / 1000 - subscriptionCreatedAt) < 48 * 3600;
    if (isNewSubscription) {
      await WebhookHandlers.handleReferralBonus(userId, invoiceId);
    }

    await WebhookHandlers.handleCommission(userId, invoiceId, amountPaid / 100);

     return {
       outcome: 'granted',
       creditsGranted: grantResult.netCredits + grantResult.welcomeBonus,
     };
  }

  static async handleSubscriptionUpdated(
    eventId: string,
    subscriptionId: string,
    newPlanName: string,
    currentPeriodStart: number,
    currentPeriodEnd: number,
    previousPlanName: string,
    onCreditsGranted?: () => void,
  ): Promise<boolean> {
    try {
      if (await isStripeEventProcessed(eventId)) return false;
      // NOTE: markStripeEventProcessed called at end so failures allow safe retry.

      if (!newPlanName || newPlanName === previousPlanName) return false;

      const previousAllotment = getPaidAllotmentForPlan(previousPlanName);
      const newAllotment = getPaidAllotmentForPlan(newPlanName);

      if (newAllotment <= previousAllotment) return false;

      const sub = await storage.getSubscription(subscriptionId);
      if (!sub) return false;

      const user = await storage.getUserByStripeCustomerId(sub.customer as string ?? "");
      if (!user) return false;

      // Determine prorated credit grant using Stripe's actual upcoming invoice amounts.
      // This accounts for coupons, trials, and billing adjustments that day-based
      // math cannot capture. Falls back to day-based calculation if Stripe API fails.
      let rounded = 0;
      try {
        const stripe = await getUncachableStripeClient();
        const upcomingInvoice = await stripe.invoices.retrieveUpcoming({
          subscription: subscriptionId,
        });

        // Sum positive proration line items — these represent charges for the new plan segment.
        const proratedChargeCents = upcomingInvoice.lines.data
          .filter((line) => line.proration && line.amount > 0)
          .reduce((sum, line) => sum + line.amount, 0);

        const newPlanMonthlyCents = Math.round(TIER_MONTHLY_PRICES[newPlanName] * 100);

        if (proratedChargeCents > 0 && newPlanMonthlyCents > 0) {
          const fraction = Math.min(1, proratedChargeCents / newPlanMonthlyCents);
          rounded = Math.floor((fraction * newAllotment) / 45) * 45;
        }
        logger.info({ proratedChargeCents, newPlanMonthlyCents, rounded }, "credits: prorated upgrade via Stripe invoice");
      } catch (stripeErr: any) {
        // Stripe unavailable — fall back to day-based proration
        logger.warn("credits: prorated upgrade Stripe lookup failed, using day-based fallback");
        const totalDays = Math.round((currentPeriodEnd - currentPeriodStart) / 86400);
        const remainingDays = Math.round((currentPeriodEnd - Date.now() / 1000) / 86400);
        if (totalDays > 0 && remainingDays > 0) {
          const diff = newAllotment - previousAllotment;
          rounded = Math.floor(Math.floor((remainingDays / totalDays) * diff) / 45) * 45;
        }
      }

      if (rounded <= 0) return false;

      await ensureUserCredits(user.id);
      await addCredits(user.id, rounded, "prorated_upgrade", false, {
        previousPlanName,
        newPlanName,
        proratedCredits: rounded,
      });
      // Report the actual credit write even if later bookkeeping fails.
      onCreditsGranted?.();

      await syncClerkPlan(user.id, newPlanName);

      // Mark processed only after all work succeeds — allows safe retry on failure
      await markStripeEventProcessed(eventId);
      return true;
    } catch (err: any) {
      logger.error("handleSubscriptionUpdated error");
      throw err;
    }
  }

  static async handleReferralBonus(referredUserId: string, invoiceId: string): Promise<void> {
    try {
      const commissions = await db
        .select()
        .from(referralCommissions)
        .where(eq(referralCommissions.referredUserId, referredUserId))
        .limit(1);

      if (commissions.length === 0) return;

      const affiliateId = commissions[0].affiliateId;

      const affiliateRows = await db.execute(sql`
        SELECT user_id FROM affiliates WHERE id = ${affiliateId} LIMIT 1
      `);
      const affiliateUserId = (affiliateRows.rows[0] as any)?.user_id ?? null;
      if (!affiliateUserId) return;

      const alreadyBonused = await db.execute(sql`
        SELECT id FROM credit_transactions
        WHERE user_id = ${affiliateUserId}
          AND type = 'referral_bonus'
          AND metadata->>'referredUserId' = ${referredUserId}
        LIMIT 1
      `);
      if (alreadyBonused.rows.length > 0) return;

      await ensureUserCredits(affiliateUserId);
      await addCredits(affiliateUserId, REFERRAL_BONUS_CREDITS, "referral_bonus", false, {
        referredUserId,
        invoiceId,
      });
      logger.info({ affiliateUserId, referredUserId, bonus: REFERRAL_BONUS_CREDITS }, "credits: referral bonus applied");
    } catch (err: any) {
      logger.error({ err: err?.message }, "handleReferralBonus error");
    }
  }

  static async handleCommission(referredUserId: string, invoiceId: string, amount: number): Promise<void> {
    try {
      const { recordCommissionForInvoice } = await import("../routes/affiliates");
      const periodStart = new Date();
      const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await recordCommissionForInvoice({
        referredUserId,
        stripeInvoiceId: invoiceId,
        revenueAmount: amount,
        billingPeriodStart: periodStart,
        billingPeriodEnd: periodEnd,
      });
    } catch {
    }
  }
}
