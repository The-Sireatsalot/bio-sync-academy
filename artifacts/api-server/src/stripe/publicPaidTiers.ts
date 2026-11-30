import { MONTHLY_PRICE_IDS } from "./priceConfig";

const PLAN_IDS: Record<string, string> = {
  Pro: "pro",
  "Pro Plus": "pro_plus",
  Max: "max",
};

// Sales visibility only: never use this to resolve existing entitlements.
export function publicPaidTierIds(): Set<string> {
  return new Set((process.env.BILLING_PUBLIC_PAID_TIERS ?? "pro")
    .split(",").map(value => value.trim().toLowerCase())
    .filter(value => Object.values(PLAN_IDS).includes(value)));
}

export function publicSubscriptionPriceIds(): Set<string> {
  const tiers = publicPaidTierIds();
  return new Set(Object.entries(MONTHLY_PRICE_IDS)
    .filter(([plan]) => tiers.has(PLAN_IDS[plan]))
    .map(([, priceId]) => priceId));
}