import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => ({
  createSession: vi.fn(),
  retrievePrice: vi.fn(),
  constructedKeys: [] as string[],
}));

vi.mock("stripe", () => ({
  default: class StripeFixture {
    checkout = { sessions: { create: mocks.createSession } };
    prices = { retrieve: mocks.retrievePrice };
    constructor(key: string) {
      mocks.constructedKeys.push(key);
    }
  },
}));

vi.mock("../stripe/priceConfig", () => ({
  CREDIT_PACK_PRICE_IDS: {
    starter: "price_credit_pack_fixture",
    plus: "price_credit_pack_plus_fixture",
  },
}));

vi.mock("../stripe/modelShopConfig", async (importOriginal) => ({
  ...await importOriginal<typeof import("../stripe/modelShopConfig")>(),
  MODEL_VARIANTS: {
    "small-no-stand": {
      id: "small-no-stand",
      name: "Small, no stand",
      unitAmount: 14900,
      testPriceId: "price_model_small_fixture",
      shippingAmount: 0,
      shippingLabel: "Free shipping",
    },
    "life-size-no-stand": {
      id: "life-size-no-stand",
      name: "Life-size, no stand",
      unitAmount: 29900,
      testPriceId: "price_model_life_fixture",
      shippingAmount: 0,
      shippingLabel: "Free shipping",
    },
    "life-size-engraved-stand": {
      id: "life-size-engraved-stand",
      name: "Life-size, with engraved wood stand",
      unitAmount: 39900,
      testPriceId: "price_model_stand_fixture",
      shippingAmount: 0,
      shippingLabel: "Free shipping",
    },
  },
}));

import modelsRouter, { resetModelCheckoutRateLimitForTests } from "../routes/models";
import { getPublicModelConfig, MODEL_SHIPPING_POLICY_TEXT, MODEL_SHIPPING_POLICY_VERSION } from "../stripe/modelShopConfig";

const app = express();
app.use(express.json(), modelsRouter);

function checkout(body: Record<string, unknown>) {
  return request(app).post("/models/checkout").send({ catalogVersion: getPublicModelConfig().catalogVersion, ...body });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.constructedKeys.length = 0;
  vi.stubEnv("STRIPE_TEST_SECRET_KEY", "sk_test_model_fixture");
  mocks.createSession.mockResolvedValue({ url: "https://checkout.stripe.test/session_fixture" });
  mocks.retrievePrice.mockImplementation(async (id: string) => ({
    id, livemode: false, active: true, currency: "usd", type: "one_time",
    unit_amount: id.includes("small") ? 14900 : id.includes("life") ? 29900 : 39900,
  }));
  vi.stubEnv("NODE_ENV", "development");
  resetModelCheckoutRateLimitForTests();
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetModelCheckoutRateLimitForTests();
});

describe("development-only Models checkout", () => {
  it("serves version names and prices from the server-owned config without calling Stripe", async () => {
    const response = await request(app).get("/models/config");
    expect(response.status).toBe(200);
    expect(response.body.variants).toEqual([
      { id: "small-no-stand", name: "Small, no stand", unitAmount: 14900 },
      { id: "life-size-no-stand", name: "Life-size, no stand", unitAmount: 29900 },
      { id: "life-size-engraved-stand", name: "Life-size, with engraved wood stand", unitAmount: 39900 },
    ]);
    expect(mocks.constructedKeys).toEqual([]);
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("exposes only allowlisted public config in production without accessing Stripe", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await request(app).get("/models/config");
    expect(response.status).toBe(200);
    expect(Object.keys(response.body).sort()).toEqual(["catalogVersion", "shippingPolicyText", "variants"]);
    expect(response.body.variants).toEqual([
      { id: "small-no-stand", name: "Small, no stand", unitAmount: 14900 },
      { id: "life-size-no-stand", name: "Life-size, no stand", unitAmount: 29900 },
      { id: "life-size-engraved-stand", name: "Life-size, with engraved wood stand", unitAmount: 39900 },
    ]);
    expect(response.body.shippingPolicyText).toBe(MODEL_SHIPPING_POLICY_TEXT);
    expect(response.body.catalogVersion).toMatch(/^[a-f0-9]{64}$/);
    for (const variant of response.body.variants) expect(Object.keys(variant).sort()).toEqual(["id", "name", "unitAmount"]);
    expect(mocks.constructedKeys).toEqual([]);
    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.retrievePrice).not.toHaveBeenCalled();
  });

  it("validates the version before calling Stripe", async () => {
    const response = await checkout({ variantId: "unexpected" });
    expect(response.status).toBe(400);
    expect(mocks.constructedKeys).toEqual([]);
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("is unavailable outside development", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await checkout({ variantId: "small-no-stand" });
    expect(response.status).toBe(404);
    expect(mocks.constructedKeys).toEqual([]);
    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.retrievePrice).not.toHaveBeenCalled();
  });

  it.each(["", "sk_live_forbidden_fixture", "rk_test_forbidden_fixture"])("refuses missing or non-sk_test_ keys without using live billing (%s)", async key => {
    vi.stubEnv("STRIPE_TEST_SECRET_KEY", key);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_never_used_fixture");
    const response = await checkout({ variantId: "small-no-stand" });
    expect(response.status).toBe(503);
    expect(response.body.error).toContain("test mode");
    expect(mocks.constructedKeys).toEqual([]);
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it.each([{ priceId: "price_injected" }, { price: 1 }, { unitAmount: 1 }])("rejects client-controlled prices: %j", async extra => {
    const response = await checkout({ variantId: "small-no-stand", ...extra });
    expect(response.status).toBe(400);
    expect(mocks.constructedKeys).toEqual([]);
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it.each([
    ["small-no-stand", "price_model_small_fixture", 0, "Small, no stand"],
    ["life-size-no-stand", "price_model_life_fixture", 0, "Life-size, no stand"],
    ["life-size-engraved-stand", "price_model_stand_fixture", 0, "Life-size, with engraved wood stand"],
  ] as const)("creates the test Checkout Session for %s with US shipping metadata", async (variantId, priceId, shippingAmount, name) => {
    const response = await checkout({ variantId });

    expect(response.status).toBe(200);
    expect(response.body.url).toBe("https://checkout.stripe.test/session_fixture");
    expect(mocks.constructedKeys).toEqual(["sk_test_model_fixture"]);
    expect(mocks.createSession).toHaveBeenCalledWith(expect.objectContaining({
      mode: "payment",
      customer_creation: "always",
      line_items: [{ price: priceId, quantity: 1 }],
      shipping_address_collection: { allowed_countries: ["US"] },
      shipping_options: [{
        shipping_rate_data: expect.objectContaining({
          type: "fixed_amount",
          fixed_amount: { amount: shippingAmount, currency: "usd" },
          display_name: "Free shipping",
          metadata: expect.objectContaining({ model_variant_id: variantId, shipping_policy_version: MODEL_SHIPPING_POLICY_VERSION }),
        }),
      }],
      metadata: expect.objectContaining({
        purchase_type: "model",
        model_variant_id: variantId,
        model_variant_name: name,
        shipping_option: "Free shipping",
        shipping_policy_version: MODEL_SHIPPING_POLICY_VERSION,
      }),
      payment_intent_data: { metadata: expect.objectContaining({ model_variant_id: variantId }) },
    }));
    const params = mocks.createSession.mock.calls.at(-1)?.[0];
    expect(params.custom_text.submit.message).toBe(MODEL_SHIPPING_POLICY_TEXT);
    expect(JSON.stringify(params)).not.toContain("placeholder");
    expect(mocks.retrievePrice).toHaveBeenCalledWith(priceId);
    expect(params).not.toHaveProperty("automatic_tax");
    expect(params.success_url).toContain("/models?session_id={CHECKOUT_SESSION_ID}");
    expect(params.cancel_url).toContain("/models?checkout=cancelled");
  });

  it("limits repeated checkout session creation per IP", async () => {
    const responses = [];
    for (let index = 0; index < 6; index++) {
      responses.push(await checkout({ variantId: "small-no-stand" }));
    }
    expect(responses.slice(0, 5).every(response => response.status === 200)).toBe(true);
    expect(responses[5].status).toBe(429);
    expect(mocks.createSession).toHaveBeenCalledTimes(5);
  });

  it.each([undefined, "stale"])("rejects a missing or stale catalog before constructing a Stripe client (%s)", async catalogVersion => {
    const response = await request(app).post("/models/checkout").send({ variantId: "small-no-stand", catalogVersion });
    expect(response.status).toBe(409);
    expect(mocks.constructedKeys).toEqual([]);
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it.each([
    { unit_amount: 15000 }, { livemode: true }, { currency: "eur" },
    { active: false }, { type: "recurring" }, { id: "price_other" },
  ])("refuses mismatched Stripe Prices before creating a Session: %j", async mismatch => {
    mocks.retrievePrice.mockResolvedValue({
      id: "price_model_small_fixture", unit_amount: 14900, currency: "usd",
      livemode: false, active: true, type: "one_time", ...mismatch,
    });
    const response = await checkout({ variantId: "small-no-stand" });
    expect(response.status).toBe(409);
    expect(mocks.createSession).not.toHaveBeenCalled();
  });
});
