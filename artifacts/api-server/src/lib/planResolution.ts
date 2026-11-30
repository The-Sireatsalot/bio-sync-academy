export type PlanName = "Free" | "Pro" | "Pro Plus" | "Max";

export const ENTITLED_SUBSCRIPTION_STATUSES = new Set(["active", "trialing"]);
export const KNOWN_PLANS: readonly PlanName[] = ["Max", "Pro Plus", "Pro", "Free"];

export const PLAN_NAME_TO_CODE: Record<PlanName, "free" | "pro" | "pro_plus" | "max"> = {
  Free: "free",
  Pro: "pro",
  "Pro Plus": "pro_plus",
  Max: "max",
};

export type PlanResolutionInput = {
  email?: unknown;
  stripeCustomerId?: unknown;
  stripeSubscriptionId?: unknown;
  subscriptionStatus?: unknown;
  subscriptionMetadata?: unknown;
  clerkPlan?: unknown;
};

export function getMaxTierEmails(): Set<string> {
  return new Set(
    (process.env.MAX_TIER_EMAILS ?? "")
      .split(",")
      .map(email => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function planFromMetadata(value: unknown): PlanName | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const planName = (value as Record<string, unknown>).planName;
  return typeof planName === "string" && KNOWN_PLANS.includes(planName as PlanName)
    ? planName as PlanName
    : null;
}

function planFromClerkMetadata(value: unknown): PlanName | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "free") return "Free";
  if (normalized === "pro") return "Pro";
  if (normalized === "pro_plus" || normalized === "pro plus") return "Pro Plus";
  if (normalized === "max") return "Max";
  return null;
}

/**
 * Shared entitlement contract for the authenticated header, feature gates,
 * and the Admin Users directory.
 *
 * A Max email override wins unconditionally. Otherwise an active/trialing
 * subscription mirror is required for paid access. Clerk metadata is only a
 * compatibility fallback when the local identity has no Stripe customer or
 * subscription pointer at all (the webhook-gap case); it is never trusted
 * after a Stripe pointer exists, including when its mirror row is missing.
 */
export function resolvePlanName(
  input: PlanResolutionInput,
  maxEmails: Set<string> = getMaxTierEmails(),
): PlanName {
  const email = asNonEmptyString(input.email);
  if (email && maxEmails.has(email.toLowerCase())) return "Max";

  const subscriptionId = asNonEmptyString(input.stripeSubscriptionId);
  const customerId = asNonEmptyString(input.stripeCustomerId);

  if (!subscriptionId) {
    if (customerId) return "Free";
    return planFromClerkMetadata(input.clerkPlan) ?? "Free";
  }

  if (!ENTITLED_SUBSCRIPTION_STATUSES.has(String(input.subscriptionStatus))) {
    return "Free";
  }

  // Unknown metadata on a verified paying subscription retains the existing
  // safe Pro allowance. An explicit Free plan remains Free.
  return planFromMetadata(input.subscriptionMetadata) ?? "Pro";
}

export function planNameToCode(plan: PlanName): "free" | "pro" | "pro_plus" | "max" {
  return PLAN_NAME_TO_CODE[plan];
}