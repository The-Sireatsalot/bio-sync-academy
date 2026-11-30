export type PlanName = "Free" | "Pro" | "Pro Plus" | "Max";
export const KNOWN_PLANS: PlanName[] = ["Max", "Pro Plus", "Pro", "Free"];

export const MONTHLY_PRICE_IDS: Record<string, string> = {
  Pro: process.env.STRIPE_PRICE_PRO_MONTHLY ?? "price_pro_monthly",
  "Pro Plus": process.env.STRIPE_PRICE_PRO_PLUS_MONTHLY ?? "price_pro_plus_monthly",
  Max: process.env.STRIPE_PRICE_MAX_MONTHLY ?? "price_max_monthly",
};

export const CREDIT_PACK_PRICE_IDS: Record<string, string> = {
  starter: process.env.STRIPE_PRICE_PACK_STARTER ?? "price_pack_starter",
  standard: process.env.STRIPE_PRICE_PACK_STANDARD ?? "price_pack_standard",
  power: process.env.STRIPE_PRICE_PACK_POWER ?? "price_pack_power",
  cohort: process.env.STRIPE_PRICE_PACK_COHORT ?? "price_pack_cohort",
};

export const TIER_MONTHLY_PRICES: Record<string, number> = {
  Free: 0,
  Pro: 29.99,
  "Pro Plus": 59.99,
  Max: 79.99,
};

export const PACK_PRICE_IDS_TO_CREDITS: Record<string, number> = {
  [CREDIT_PACK_PRICE_IDS.starter]: 180,
  [CREDIT_PACK_PRICE_IDS.standard]: 450,
  [CREDIT_PACK_PRICE_IDS.power]: 1350,
  [CREDIT_PACK_PRICE_IDS.cohort]: 10000,
};

export const PRICE_ID_TO_PLAN_NAME: Record<string, PlanName> = Object.fromEntries(
  Object.entries(MONTHLY_PRICE_IDS).map(([plan, priceId]) => [priceId, plan as PlanName])
);

export function getPlanNameFromPriceId(priceId: string): PlanName | null {
  return PRICE_ID_TO_PLAN_NAME[priceId] ?? null;
}

export function getPaidAllotmentForPlan(planName: string): number {
  const allotments: Record<string, number> = {
    Free: 0,
    Pro: 630,
    "Pro Plus": 2250,
    Max: 6300,
  };
  return allotments[planName] ?? 0;
}
