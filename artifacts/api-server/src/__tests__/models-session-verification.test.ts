import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  class FixtureValidationError extends Error {
    reason = "invalid_fixture";
  }
  return {
  retrieve: vi.fn(),
  findOrder: vi.fn(),
  stripeClient: { checkout: { sessions: { create: vi.fn(), retrieve: vi.fn() } } },
    FixtureValidationError,
  };
});

vi.mock("../stripe/modelTestStripeClient", () => ({
  getModelTestStripeClient: () => mocks.stripeClient,
  ModelTestStripeConfigurationError: class ModelTestStripeConfigurationError extends Error {},
}));
vi.mock("../stripe/priceConfig", () => ({ CREDIT_PACK_PRICE_IDS: {} }));
vi.mock("../stripe/modelShopConfig", async (importOriginal) => ({
  ...await importOriginal<typeof import("../stripe/modelShopConfig")>(),
  MODEL_VARIANTS: {
    "small-no-stand": {
      id: "small-no-stand", name: "Small, no stand", testPriceId: "price_model_small",
      unitAmount: 14900, shippingAmount: 1000, shippingLabel: "US flat shipping $10 (placeholder)",
    },
  },
}));
vi.mock("../lib/modelOrders", () => ({
  findModelOrderBySession: mocks.findOrder,
  ModelOrderValidationError: mocks.FixtureValidationError,
  retrieveVerifiedModelSession: mocks.retrieve,
}));

import modelsRouter from "../routes/models";

function app() {
  const instance = express();
  instance.use(express.json(), modelsRouter);
  return instance;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  mocks.retrieve.mockResolvedValue({
    session: { id: "cs_test_verified" },
    verified: {
      checkoutSessionId: "cs_test_verified",
      variantId: "small-no-stand",
      variantName: "Small, no stand",
      amountSubtotal: 14900,
      shippingAmount: 1000,
      paidAmount: 15900,
      currency: "usd",
      shippingAddressLine1: "1 Test St",
      shippingAddressCity: "Hereford",
      shippingAddressState: "AZ",
      shippingAddressCountry: "US",
      shippingAddressPostalCode: "85615",
    },
  });
  mocks.findOrder.mockResolvedValue({
    id: "order-verified",
    status: "paid",
    customerEmail: "private@example.test",
    shippingAddressLine1: "Private address",
  });
});

describe("public Models checkout verification", () => {
  it("returns a verified summary without exposing customer or address fields", async () => {
    const response = await request(app()).get("/models/checkout-session?session_id=cs_test_verified");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      sessionId: "cs_test_verified",
      variantName: "Small, no stand",
      paidAmount: 15900,
      orderRecorded: true,
      orderId: "order-verified",
    });
    expect(response.body).not.toHaveProperty("customerEmail");
    expect(response.body).not.toHaveProperty("shippingAddressLine1");
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("returns a verified summary while the order row is still pending", async () => {
    mocks.findOrder.mockResolvedValue(null);
    const response = await request(app()).get("/models/checkout-session?session_id=cs_test_verified");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ paidAmount: 15900, orderRecorded: false, orderRecordAvailable: true });
  });

  it("returns a review flag before the order record exists without exposing the address", async () => {
    mocks.findOrder.mockResolvedValue(null);
    const original = await mocks.retrieve();
    mocks.retrieve.mockResolvedValue({
      ...original, verified: { ...original.verified, shippingAddressState: "AK", shippingAddressPostalCode: "99501" },
    });
    const response = await request(app()).get("/models/checkout-session?session_id=cs_test_verified");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ orderRecorded: false, shippingReviewRequired: true });
    expect(response.body.shippingReviewReason).toContain("Alaska");
    expect(response.body).not.toHaveProperty("shippingAddressState");
    expect(response.body).not.toHaveProperty("customerEmail");
  });

  it("does not fail payment verification just because the order lookup is unavailable", async () => {
    mocks.findOrder.mockRejectedValue(new Error("fixture database unavailable"));
    const response = await request(app()).get("/models/checkout-session?session_id=cs_test_verified");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ paidAmount: 15900, orderRecorded: false, orderRecordAvailable: false });
  });

  it("rejects missing, malformed, and invalid Stripe sessions without a success payload", async () => {
    expect((await request(app()).get("/models/checkout-session")).status).toBe(404);
    expect((await request(app()).get("/models/checkout-session?session_id=cs_live_not_test")).status).toBe(404);
    mocks.retrieve.mockRejectedValue(new mocks.FixtureValidationError("unpaid"));
    const invalid = await request(app()).get("/models/checkout-session?session_id=cs_test_unpaid");
    expect(invalid.status).toBe(404);
    expect(mocks.findOrder).not.toHaveBeenCalled();
  });

  it("does not expose sandbox verification outside development", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await request(app()).get("/models/checkout-session?session_id=cs_test_verified");
    expect(response.status).toBe(404);
    expect(mocks.retrieve).not.toHaveBeenCalled();
  });
});
