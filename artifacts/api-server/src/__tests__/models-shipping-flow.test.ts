import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import type Stripe from "stripe";

const mocks = vi.hoisted(() => ({
  rows: new Map<string, Record<string, unknown>>(),
  insert: vi.fn(), select: vi.fn(), conflict: vi.fn(), proxy: vi.fn(),
  retrieve: vi.fn(), constructEvent: vi.fn(),
  sessionColumn: { name: "checkoutSessionId" },
}));
vi.mock("@workspace/db", () => ({
  db: { insert: mocks.insert, select: mocks.select },
  modelOrders: { checkoutSessionId: mocks.sessionColumn },
}));
vi.mock("drizzle-orm", () => ({
  eq: (_column: unknown, value: unknown) => value,
  desc: vi.fn(), inArray: vi.fn(),
}));
vi.mock("@replit/connectors-sdk", () => ({
  ReplitConnectors: class { proxy = mocks.proxy; },
}));
vi.mock("../stripe/modelShopConfig", async importOriginal => {
  const actual = await importOriginal<typeof import("../stripe/modelShopConfig")>();
  return {
    ...actual,
    MODEL_VARIANTS: {
      ...actual.MODEL_VARIANTS,
      "small-no-stand": { ...actual.MODEL_VARIANTS["small-no-stand"], testPriceId: "price_fixture_small" },
    },
  };
});

import { createModelsWebhookHandler } from "../lib/modelsWebhook";
import { recordVerifiedModelOrder } from "../lib/modelOrders";
import { emailNewModelOrder } from "../lib/modelOrderEmail";
import { MODEL_SHIPPING_POLICY_VERSION } from "../stripe/modelShopConfig";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("STRIPE_MODELS_WEBHOOK_SECRET", "whsec_fixture_only");
  mocks.rows.clear();
  mocks.insert.mockReturnValue({
    values: (row: Record<string, unknown>) => ({
      onConflictDoNothing: (options: unknown) => {
        mocks.conflict(options);
        return { returning: async () => {
          const key = row.checkoutSessionId as string;
          // Simulate the database's atomic unique-session INSERT ... ON CONFLICT.
          if (mocks.rows.has(key)) return [];
          const stored = { ...row, id: "fixture-order", createdAt: new Date(0), updatedAt: new Date(0) };
          mocks.rows.set(key, stored);
          return [stored];
        } };
      },
    }),
  });
  mocks.select.mockReturnValue({
    from: () => ({
      where: (sessionId: string) => ({ limit: async () => [mocks.rows.get(sessionId)] }),
    }),
  });
  mocks.proxy.mockResolvedValue({ ok: true, json: async () => ({ id: "fixture-notification" }) });
  mocks.constructEvent.mockReturnValue({
    id: "evt_fixture_model", type: "checkout.session.completed", livemode: false,
    data: { object: { id: "cs_test_shipping", livemode: false, metadata: { purchase_type: "model" } } },
  });
});

describe("fixture-only model shipping, persistence and notification flow", () => {
  it.each([
    ["AK", "99501", "needs_review"],
    ["DC", "20001", "paid"],
  ])("records %s once and notifies once across concurrent duplicate deliveries", async (state, postalCode, expectedStatus) => {
    mocks.retrieve.mockResolvedValue({
      id: "cs_test_shipping", livemode: false, status: "complete", payment_status: "paid", mode: "payment",
      metadata: {
        purchase_type: "model", model_family: "turner-syndrome-heart",
        model_variant_id: "small-no-stand", model_variant_name: "Small, no stand",
        shipping_option: "Free shipping", shipping_policy_version: MODEL_SHIPPING_POLICY_VERSION,
      },
      line_items: { has_more: false, data: [{
        quantity: 1, price: { id: "price_fixture_small", unit_amount: 14900, currency: "usd" },
      }] },
      amount_subtotal: 14900, amount_total: 14900, currency: "usd",
      shipping_cost: { amount_total: 0 }, payment_intent: "pi_fixture",
      shipping_details: {
        name: "Fixture Buyer",
        address: { line1: "1 Test St", city: "Fixture City", state, postal_code: postalCode, country: "US" },
      },
      customer_details: { email: "buyer@example.test", name: "Fixture Buyer" },
    });
    const stripe = {
      checkout: { sessions: { retrieve: mocks.retrieve } },
      webhooks: { constructEvent: mocks.constructEvent },
    } as unknown as Stripe;
    const app = express();
    app.post("/models/webhook", express.raw({ type: "application/json" }), createModelsWebhookHandler({
      getStripe: () => stripe, recordOrder: recordVerifiedModelOrder, notify: emailNewModelOrder,
    }));
    const deliver = () => request(app).post("/models/webhook").set("Content-Type", "application/json")
      .set("stripe-signature", "fixture-signature").send(Buffer.from("{}"));
    const results = await Promise.all([deliver(), deliver()]);
    expect(results.every(result => result.status === 200 && result.body.recorded === true)).toBe(true);
    expect(results.map(result => result.body.duplicate).sort()).toEqual([false, true]);
    expect(mocks.rows.size).toBe(1);
    expect(mocks.rows.get("cs_test_shipping")).toMatchObject({ status: expectedStatus, paidAmount: 14900, shippingAmount: 0 });
    expect(mocks.conflict).toHaveBeenCalledWith({ target: mocks.sessionColumn });
    expect(mocks.proxy).toHaveBeenCalledTimes(1);
    const email = Buffer.from(JSON.parse(mocks.proxy.mock.calls[0][2].body).raw, "base64url").toString("utf8");
    if (expectedStatus === "needs_review") {
      expect(email).toContain("Subject: New sandbox model order - Needs review");
      expect(email).toContain("Alaska is outside the supported shipping area.");
    } else {
      expect(email).not.toContain("Needs review");
    }
  });
});
