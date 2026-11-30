import { describe, expect, it } from "vitest";
import {
  getPublicModelConfig,
  MODEL_SHIPPING_POLICY_TEXT,
  MODEL_VARIANTS,
} from "./modelShopConfig";

describe("model shop Stripe catalog configuration", () => {
  it("keeps the version name in each Stripe product name used for the Checkout line item", () => {
    for (const variant of Object.values(MODEL_VARIANTS)) {
      expect(variant.stripeProductName).toContain(variant.name);
    }
  });

  it("keeps USD prices unchanged and gives every version free shipping", () => {
    expect(MODEL_VARIANTS["small-no-stand"]).toMatchObject({
      unitAmount: 14900,
      shippingAmount: 0,
    });
    expect(MODEL_VARIANTS["life-size-no-stand"]).toMatchObject({
      unitAmount: 29900,
      shippingAmount: 0,
    });
    expect(MODEL_VARIANTS["life-size-engraved-stand"]).toMatchObject({
      unitAmount: 39900,
      shippingAmount: 0,
    });
  });

  it("returns a stable public catalog from the same server-owned amounts without Price IDs", () => {
    const config = getPublicModelConfig();
    expect(config).toEqual(getPublicModelConfig());
    expect(config.shippingPolicyText).toBe(MODEL_SHIPPING_POLICY_TEXT);
    expect(config.variants.map(v => v.unitAmount)).toEqual(Object.values(MODEL_VARIANTS).map(v => v.unitAmount));
    expect(JSON.stringify(config)).not.toContain("testPriceId");
  });
});
