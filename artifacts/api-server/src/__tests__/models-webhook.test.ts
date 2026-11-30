import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import type Stripe from "stripe";

const mocks = vi.hoisted(() => {
  class FixtureValidationError extends Error {
    reason = "invalid_fixture";
  }
  return {
  constructEvent: vi.fn(),
  retrieveVerified: vi.fn(),
  recordOrder: vi.fn(),
  notify: vi.fn(),
  handleCheckoutCompleted: vi.fn(),
  handleInvoicePaid: vi.fn(),
  handleSubscriptionUpdated: vi.fn(),
  FixtureValidationError,
  };
});

vi.mock("../lib/modelOrderEmail", () => ({ emailNewModelOrder: mocks.notify }));
vi.mock("../lib/modelOrders", () => ({
  ModelOrderValidationError: mocks.FixtureValidationError,
  retrieveVerifiedModelSession: mocks.retrieveVerified,
  recordVerifiedModelOrder: mocks.recordOrder,
}));
vi.mock("../stripe/webhookHandlers", () => ({
  WebhookHandlers: {
    handleCheckoutCompleted: mocks.handleCheckoutCompleted,
    handleInvoicePaid: mocks.handleInvoicePaid,
    handleSubscriptionUpdated: mocks.handleSubscriptionUpdated,
  },
}));

import { createModelsWebhookHandler } from "../lib/modelsWebhook";

const order = { id: "order-1", variantName: "Small, no stand", paidAmount: 15900 };
const modelEvent = {
  id: "evt_test_model",
  type: "checkout.session.completed",
  livemode: false,
  data: { object: { id: "cs_test_model", livemode: false, metadata: { purchase_type: "model" } } },
} as unknown as Stripe.Event;

function makeApp() {
  const stripe = {
    webhooks: { constructEvent: mocks.constructEvent },
  } as unknown as Stripe;
  const handler = createModelsWebhookHandler({
    getStripe: () => stripe,
    recordOrder: mocks.recordOrder,
    notify: mocks.notify,
  });
  const app = express();
  app.post("/api/models/webhook", express.raw({ type: "application/json" }), handler);
  return app;
}

function deliver(app: express.Express, signature = "sig_fixture") {
  return request(app)
    .post("/api/models/webhook")
    .set("Content-Type", "application/json")
    .set("stripe-signature", signature)
    .send(Buffer.from("{}"));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("STRIPE_MODELS_WEBHOOK_SECRET", "whsec_models_fixture");
  mocks.constructEvent.mockReturnValue(modelEvent);
  mocks.retrieveVerified.mockResolvedValue({ session: {}, verified: { checkoutSessionId: "cs_test_model" } });
  mocks.recordOrder.mockResolvedValue({ order, created: true });
  mocks.notify.mockResolvedValue(undefined);
});

describe("isolated sandbox Models webhook", () => {
  it("notifies the owner exactly once for a Needs review order across duplicate deliveries", async () => {
    const reviewOrder = { ...order, status: "needs_review" };
    mocks.recordOrder.mockResolvedValueOnce({ order: reviewOrder, created: true })
      .mockResolvedValueOnce({ order: reviewOrder, created: false });
    const app = makeApp();
    expect((await deliver(app)).body).toMatchObject({ recorded: true, duplicate: false });
    expect((await deliver(app)).body).toMatchObject({ recorded: true, duplicate: true });
    expect(mocks.notify).toHaveBeenCalledTimes(1);
    expect(mocks.notify).toHaveBeenCalledWith(reviewOrder);
    expect(mocks.handleCheckoutCompleted).not.toHaveBeenCalled();
    expect(mocks.handleInvoicePaid).not.toHaveBeenCalled();
    expect(mocks.handleSubscriptionUpdated).not.toHaveBeenCalled();
  });
  it("records one order and sends one limited notification across duplicate deliveries", async () => {
    mocks.recordOrder
      .mockResolvedValueOnce({ order, created: true })
      .mockResolvedValueOnce({ order, created: false });

    const app = makeApp();
    const first = await deliver(app);
    const duplicate = await deliver(app);

    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ recorded: true, duplicate: false });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body).toMatchObject({ recorded: true, duplicate: true });
    expect(mocks.recordOrder).toHaveBeenCalledTimes(2);
    expect(mocks.notify).toHaveBeenCalledTimes(1);
  });

  it("does not fail Stripe delivery when the alert email fails", async () => {
    mocks.notify.mockRejectedValue(new Error("fixture email failure"));
    const response = await deliver(makeApp());

    expect(response.status).toBe(200);
    expect(mocks.recordOrder).toHaveBeenCalledTimes(1);
  });

  it("refuses delivery outside the development sandbox", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await deliver(makeApp());
    expect(response.status).toBe(404);
    expect(mocks.constructEvent).not.toHaveBeenCalled();
    expect(mocks.recordOrder).not.toHaveBeenCalled();
  });

  it.each([
    ["live event", { ...modelEvent, livemode: true }],
    ["non-model event", { ...modelEvent, data: { object: { id: "cs_test_other", livemode: false, metadata: { purchase_type: "subscription" } } } }],
  ])("ignores a %s without writing any order", async (_label, event) => {
    mocks.constructEvent.mockReturnValue(event);
    const response = await deliver(makeApp());

    expect(response.status).toBe(200);
    expect(mocks.retrieveVerified).not.toHaveBeenCalled();
    expect(mocks.recordOrder).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("rejects bad signatures and retries persistence failures without touching billing handlers", async () => {
    mocks.constructEvent.mockImplementationOnce(() => { throw new Error("invalid signature"); });
    const app = makeApp();
    const badSignature = await deliver(app, "bad");
    expect(badSignature.status).toBe(400);
    expect(mocks.recordOrder).not.toHaveBeenCalled();

    mocks.recordOrder.mockRejectedValueOnce(new Error("database fixture failure"));
    const persistenceFailure = await deliver(app);
    expect(persistenceFailure.status).toBe(500);
  });

  it("does not grant or mutate subscription credits for a model purchase", async () => {
    const response = await deliver(makeApp());
    expect(response.status).toBe(200);
    expect(mocks.handleCheckoutCompleted).not.toHaveBeenCalled();
    expect(mocks.handleInvoicePaid).not.toHaveBeenCalled();
    expect(mocks.handleSubscriptionUpdated).not.toHaveBeenCalled();
  });
});
