import { createHash } from "node:crypto";

export const MODEL_SHOP_FAMILY = "turner-syndrome-heart";
export const MODEL_SHOP_PRODUCT_NAME = "Turner Syndrome Heart Model";

export const MODEL_SHIPPING_POLICY_VERSION = "contiguous48-dc-free-v1";
export const MODEL_SHIPPING_POLICY_TEXT =
  "Free shipping within the contiguous United States (the 48 states and Washington, DC). We do not currently ship outside the contiguous U.S.";

// Compatibility only: never used when creating new Checkout Sessions.
export const MODEL_LEGACY_SHIPPING = {
  "small-no-stand": { amount: 1000, label: "US flat shipping $10 (placeholder)" },
  "life-size-no-stand": { amount: 1500, label: "US flat shipping $15 (placeholder)" },
  "life-size-engraved-stand": { amount: 2000, label: "US flat shipping $20 (placeholder)" },
} as const;

export const MODEL_VARIANTS = {
  "small-no-stand": {
    id: "small-no-stand",
    name: "Small, no stand",
    stripeProductName: `${MODEL_SHOP_PRODUCT_NAME} — Small, no stand`,
    unitAmount: 14900,
    shippingAmount: 0,
    shippingLabel: "Free shipping",
    testPriceId: process.env.MODEL_SHOP_TEST_PRICE_SMALL_NO_STAND ?? "",
  },
  "life-size-no-stand": {
    id: "life-size-no-stand",
    name: "Life-size, no stand",
    stripeProductName: `${MODEL_SHOP_PRODUCT_NAME} — Life-size, no stand`,
    unitAmount: 29900,
    shippingAmount: 0,
    shippingLabel: "Free shipping",
    testPriceId: process.env.MODEL_SHOP_TEST_PRICE_LIFE_SIZE_NO_STAND ?? "",
  },
  "life-size-engraved-stand": {
    id: "life-size-engraved-stand",
    name: "Life-size, with engraved wood stand",
    stripeProductName: `${MODEL_SHOP_PRODUCT_NAME} — Life-size, with engraved wood stand`,
    unitAmount: 39900,
    shippingAmount: 0,
    shippingLabel: "Free shipping",
    testPriceId: process.env.MODEL_SHOP_TEST_PRICE_LIFE_SIZE_ENGRAVED_STAND ?? "",
  },
} as const;

export type ModelVariantId = keyof typeof MODEL_VARIANTS;

export function getPublicModelConfig() {
  const catalog = {
    variants: Object.values(MODEL_VARIANTS).map(({ id, name, unitAmount }) => ({ id, name, unitAmount })),
    shippingPolicyText: MODEL_SHIPPING_POLICY_TEXT,
  };
  const catalogVersion = createHash("sha256")
    .update(JSON.stringify({ ...catalog, shippingPolicyVersion: MODEL_SHIPPING_POLICY_VERSION }))
    .digest("hex");
  return { ...catalog, catalogVersion };
}
