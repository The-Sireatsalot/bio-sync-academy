/**
 * clerkSyncRecovery.ts
 *
 * Periodic background job that automatically re-syncs Clerk publicMetadata for
 * any user whose last sync attempt failed (clerkSyncFailedAt IS NOT NULL).
 *
 * Safety contract
 * ───────────────
 * The job MUST NOT downgrade a paying user due to a transient DB/Stripe error.
 * It therefore uses `resolveClerkPlanStrict` — a resolver that propagates
 * errors rather than defaulting to "free".  If plan resolution fails for any
 * reason the user is skipped: their clerkSyncFailedAt flag stays set and the
 * admin dashboard continues to surface the account.
 *
 * Only when we have positively confirmed that no entitled subscription exists
 * do we write "free" to Clerk metadata.
 *
 * Outcome accuracy
 * ────────────────
 * syncClerkPlan returns { success: boolean } so we can report real counts.
 * A Clerk API error that exhausts retries returns { success: false } and
 * leaves clerkSyncFailedAt set — we count that as a failure, not a success.
 */

import { pool } from "@workspace/db";
import { logger } from "./logger";
import { syncClerkPlan } from "../stripe/webhookHandlers";
import { storage } from "../stripe/storage";

const INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

// ─── Strict plan resolver ─────────────────────────────────────────────────────

/**
 * Determines the current plan for a user without any fallback-to-free on
 * errors.  This is intentionally stricter than `getPlanName`:
 *
 * - DB / storage errors are propagated (the caller skips the user).
 * - "free" is only returned after we have positively confirmed there is no
 *   active or trialing subscription.
 *
 * Returns the plan string to pass to syncClerkPlan (lowercase "free" matches
 * the convention used in Clerk publicMetadata).
 *
 * @throws {Error} on any storage/DB failure so the caller can skip safely.
 */
export async function resolveClerkPlanStrict(userId: string): Promise<string> {
  // May throw — propagate to caller.
  const user = await storage.getUser(userId);

  if (!user?.stripeSubscriptionId) {
    // No subscription row at all → confirmed free.
    return "free";
  }

  // May throw — propagate to caller.
  const subscription = await storage.getSubscription(user.stripeSubscriptionId);

  const ENTITLED_STATUSES = new Set(["active", "trialing"]);
  if (!subscription || !ENTITLED_STATUSES.has(subscription.status as string)) {
    // Subscription row found but it is cancelled/past_due/etc → confirmed free.
    return "free";
  }

  const meta = (subscription.metadata ?? {}) as Record<string, string>;
  const KNOWN_PAID_PLANS = ["Pro", "Pro Plus", "Max"];

  if (meta.planName && KNOWN_PAID_PLANS.includes(meta.planName)) {
    return meta.planName;
  }

  // Active subscription without a recognised plan name — treat as Pro
  // (they are a paying customer; defaulting to free here would be wrong).
  return "Pro";
}

// ─── Recovery pass ────────────────────────────────────────────────────────────

/**
 * Run one recovery pass: find all users with a stuck Clerk sync flag and
 * attempt to re-sync them.
 *
 * Errors are isolated per user:
 * - Plan-lookup errors → skip user (log warning, do NOT call syncClerkPlan).
 * - Clerk sync failure → syncClerkPlan handles retries, returns { success: false },
 *   and leaves clerkSyncFailedAt set so the admin dashboard still surfaces them.
 */
export async function runClerkSyncRecovery(): Promise<void> {
  let rows: { id: string }[];

  try {
    const result = await pool.query<{ id: string }>(
      `SELECT id FROM users WHERE clerk_sync_failed_at IS NOT NULL`,
    );
    rows = result.rows;
  } catch (err: any) {
    logger.warn({ err: err?.message }, "clerkSyncRecovery: DB query failed (skipping pass)");
    return;
  }

  if (rows.length === 0) {
    logger.info("clerkSyncRecovery: no users with stuck Clerk sync — nothing to do");
    return;
  }

  logger.info({ count: rows.length }, "clerkSyncRecovery: found users with failed Clerk sync, retrying");

  let successCount = 0;
  let failureCount = 0;
  let skippedCount = 0;

  for (const { id: userId } of rows) {
    let plan: string;

    try {
      plan = await resolveClerkPlanStrict(userId);
    } catch (err: any) {
      // Could not determine plan — do NOT touch Clerk metadata; leave the flag
      // set so the admin dashboard keeps the user visible.
      logger.warn(
        { userId, err: err?.message },
        "clerkSyncRecovery: plan lookup failed — skipping user to avoid downgrade",
      );
      skippedCount++;
      continue;
    }

    // syncClerkPlan handles its own retries and returns { success: boolean }.
    // On success it clears clerkSyncFailedAt; on failure it leaves it set.
    const { success } = await syncClerkPlan(userId, plan);
    if (success) {
      successCount++;
    } else {
      failureCount++;
    }
  }

  logger.info(
    { successCount, failureCount, skippedCount, total: rows.length },
    "clerkSyncRecovery: pass complete",
  );
}

// ─── Scheduler ───────────────────────────────────────────────────────────────

/**
 * Start the periodic Clerk sync recovery scheduler.
 * Returns the NodeJS.Timeout so callers can clear it in tests if needed.
 */
export function startClerkSyncRecoveryScheduler(): NodeJS.Timeout {
  // Run an initial pass shortly after startup (non-blocking, fire-and-forget).
  runClerkSyncRecovery().catch((err) => {
    logger.warn({ err }, "clerkSyncRecovery: initial pass encountered an unexpected error");
  });

  // Then repeat every INTERVAL_MS.
  const handle = setInterval(() => {
    runClerkSyncRecovery().catch((err) => {
      logger.warn({ err }, "clerkSyncRecovery: scheduled pass encountered an unexpected error");
    });
  }, INTERVAL_MS);

  // Allow Node to exit cleanly even if the interval is active.
  if (handle.unref) handle.unref();

  logger.info({ intervalMs: INTERVAL_MS }, "clerkSyncRecovery: scheduler started");
  return handle;
}
