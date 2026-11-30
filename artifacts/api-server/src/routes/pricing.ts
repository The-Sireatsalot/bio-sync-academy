import { Router } from "express";
import { CREDIT_PACK_PRICE_IDS, MONTHLY_PRICE_IDS, TIER_MONTHLY_PRICES } from "../stripe/priceConfig";
import { ACTION_COSTS, TIER_PAID_ALLOTMENTS, FREE_MONTHLY_ALLOTMENT, CREDIT_PACKS } from "../lib/credits";
import { publicPaidTierIds } from "../stripe/publicPaidTiers";

const router = Router();

const TIERS = [
  {
    id: "free",
    name: "Free",
    monthly: { price: 0, priceId: null },
    freeCreditsPerMonth: FREE_MONTHLY_ALLOTMENT,
    paidCreditsPerMonth: 0,
    highlighted: false,
    features: [
      `${FREE_MONTHLY_ALLOTMENT} free credits/month`,
      "No paid credit allotment",
      "Unlimited NCLEX practice questions",
      "Full Drug Index",
      "Clinical Tools",
      "Browse community content",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    monthly: {
      price: TIER_MONTHLY_PRICES["Pro"],
      priceId: MONTHLY_PRICE_IDS["Pro"],
    },
    freeCreditsPerMonth: FREE_MONTHLY_ALLOTMENT,
    paidCreditsPerMonth: TIER_PAID_ALLOTMENTS["Pro"],
    highlighted: true,
    badge: "Most Popular",
    features: [
      `${FREE_MONTHLY_ALLOTMENT} free credits/month`,
      `${TIER_PAID_ALLOTMENTS["Pro"].toLocaleString()} paid credits/month`,
      "Paid credits never expire",
      "NCLEX Tutor Mode",
      "NCLEX Timed Mode",
      "Pathway sharing",
    ],
  },
  {
    id: "pro_plus",
    name: "Pro Plus",
    monthly: {
      price: TIER_MONTHLY_PRICES["Pro Plus"],
      priceId: MONTHLY_PRICE_IDS["Pro Plus"],
    },
    freeCreditsPerMonth: FREE_MONTHLY_ALLOTMENT,
    paidCreditsPerMonth: TIER_PAID_ALLOTMENTS["Pro Plus"],
    highlighted: false,
    features: [
      `${FREE_MONTHLY_ALLOTMENT} free credits/month`,
      `${TIER_PAID_ALLOTMENTS["Pro Plus"].toLocaleString()} paid credits/month`,
      "NCLEX Body System filters",
      "Priority MAIA responses",
      "Unlimited community publishing",
      "All Pro features",
    ],
  },
  {
    id: "max",
    name: "Max",
    monthly: {
      price: TIER_MONTHLY_PRICES["Max"],
      priceId: MONTHLY_PRICE_IDS["Max"],
    },
    freeCreditsPerMonth: FREE_MONTHLY_ALLOTMENT,
    paidCreditsPerMonth: TIER_PAID_ALLOTMENTS["Max"],
    highlighted: false,
    features: [
      `${FREE_MONTHLY_ALLOTMENT} free credits/month`,
      `${TIER_PAID_ALLOTMENTS["Max"].toLocaleString()} paid credits/month`,
      "All Pro Plus features",
      "Early access to new features",
      "Admin analytics access",
    ],
  },
];

const CREDIT_PACKS_WITH_IDS = CREDIT_PACKS.map(pack => ({
  ...pack,
  priceId: CREDIT_PACK_PRICE_IDS[pack.id] ?? null,
  perCreditCost: (pack.priceCents / pack.credits).toFixed(3),
}));

router.get("/pricing", (_req, res) => {
  const publicTiers = publicPaidTierIds();
  res.json({
    tiers: TIERS.filter(tier => tier.id === "free" || publicTiers.has(tier.id)),
    creditPacks: CREDIT_PACKS_WITH_IDS,
    actionCosts: ACTION_COSTS,
    freeMonthlyAllotment: FREE_MONTHLY_ALLOTMENT,
  });
});

export default router;
