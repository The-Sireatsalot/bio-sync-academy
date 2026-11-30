// Shared subscription-tier lookup used by any route that needs to gate an
// AI-powered feature behind the user's plan (MAIA chat, NCLEX generation,
// breakdowns, etc). Extracted from the pattern originally written for MAIA in
// routes/educator.ts so new routes don't re-implement the Stripe lookup.

import { storage } from "../stripe/storage";
import {
  getMaxTierEmails,
  resolvePlanName,
  type PlanName,
} from "./planResolution";

export type { PlanName } from "./planResolution";

// ─── Daily rate limiter ──────────────────────────────────────────────────────
// Simple in-memory per-user daily counter keyed on `{userId}:{action}:{date}`.
// Resets naturally when the date changes (UTC). Suitable for lightweight AI
// feature gates where the exact count surviving a server restart is not critical.

const _dailyCounters = new Map<string, number>();

export interface DailyLimiterConfig {
  /** Logical name for the action being gated (used as part of the counter key). */
  action: string;
  /** Max calls per day for Free users. -1 = unlimited. */
  freeLimit: number;
  /** Max calls per day for any paid user (Pro, Pro Plus, Max). -1 = unlimited. */
  proLimit: number;
}

export interface DailyLimiter {
  /**
   * Check whether this userId is under their daily limit and, if so, consume
   * one credit. Returns `{ allowed, remaining }`.
   * `remaining` is null when the plan has no limit.
   */
  checkAndIncrement(userId: string): Promise<{ allowed: boolean; remaining: number | null }>;
  /** Check the limit without consuming a credit. */
  check(userId: string): Promise<{ allowed: boolean; remaining: number | null }>;
}

/**
 * Create a named daily rate limiter. Call once at module load time and reuse
 * the returned object — it holds the in-memory counter state.
 *
 * @example
 *   const limiter = createDailyLimiter({ action: "med_math_variation", freeLimit: 5, proLimit: -1 });
 *   const { allowed } = await limiter.checkAndIncrement(userId);
 */
export function createDailyLimiter(config: DailyLimiterConfig): DailyLimiter {
  function todayKey(userId: string): string {
    const date = new Date().toISOString().slice(0, 10); // YYYY-MM-DD UTC
    return `${userId}:${config.action}:${date}`;
  }

  async function getLimit(userId: string): Promise<number> {
    const plan = await getPlanName(userId);
    return plan === "Free" ? config.freeLimit : config.proLimit;
  }

  return {
    async checkAndIncrement(userId) {
      const limit = await getLimit(userId);
      if (limit === -1) return { allowed: true, remaining: null };
      const key = todayKey(userId);
      const current = _dailyCounters.get(key) ?? 0;
      if (current >= limit) return { allowed: false, remaining: 0 };
      _dailyCounters.set(key, current + 1);
      return { allowed: true, remaining: limit - current - 1 };
    },
    async check(userId) {
      const limit = await getLimit(userId);
      if (limit === -1) return { allowed: true, remaining: null };
      const key = todayKey(userId);
      const current = _dailyCounters.get(key) ?? 0;
      return { allowed: current < limit, remaining: Math.max(0, limit - current) };
    },
  };
}

// Resolves a user's plan name from their active Stripe subscription metadata.
// Fails safe to "Free" on any lookup error, missing subscription, or
// unrecognised plan name that isn't at least a known paying-plan fallback.
export async function getPlanName(userId: string): Promise<PlanName> {
  try {
    const user = await storage.getUser(userId);
    const subscription = user?.stripeSubscriptionId
      ? await storage.getSubscription(user.stripeSubscriptionId)
      : null;
    return resolvePlanName({
      email: user?.email,
      stripeCustomerId: user?.stripeCustomerId,
      stripeSubscriptionId: user?.stripeSubscriptionId,
      subscriptionStatus: subscription?.status,
      subscriptionMetadata: subscription?.metadata,
    }, getMaxTierEmails());
  } catch {
    return "Free";
  }
}

