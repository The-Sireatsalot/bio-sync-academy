import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => ({
  userId: "fixture_user" as string | null,
  getUser: vi.fn(),
  listProductsWithPrices: vi.fn(),
  customer: vi.fn(),
  checkout: vi.fn(),
  list: vi.fn(),
}));
vi.mock("@clerk/express", () => ({ getAuth: () => ({ userId: mocks.userId }) }));
vi.mock("../stripe/storage", () => ({ storage: {
  getUser: mocks.getUser, listProductsWithPrices: mocks.listProductsWithPrices,
} }));
vi.mock("../stripe/stripeService", () => ({ stripeService: {
  getOrCreateCustomer: mocks.customer, createCheckoutSession: mocks.checkout,
} }));
vi.mock("../stripe/stripeClient", () => ({
  getUncachableStripeClient: async () => ({ subscriptions: { list: mocks.list } }),
}));
vi.mock("../stripe/webhookHandlers", () => ({ WebhookHandlers: {}, syncClerkPlan: vi.fn() }));
vi.mock("../lib/logger", () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("../lib/credits", () => ({
  markStripeEventProcessed: vi.fn(),
  ACTION_COSTS: {}, FREE_MONTHLY_ALLOTMENT: 45,
  TIER_PAID_ALLOTMENTS: { Pro: 630, "Pro Plus": 2250, Max: 6300 },
  CREDIT_PACKS: [{ id: "starter", credits: 180, priceCents: 999 }],
}));

import stripeRouter from "../routes/stripe";
import pricingRouter from "../routes/pricing";
import { MONTHLY_PRICE_IDS, CREDIT_PACK_PRICE_IDS } from "../stripe/priceConfig";

const app = express();
app.use(express.json(), stripeRouter, pricingRouter);
const checkout = (priceId = MONTHLY_PRICE_IDS.Pro) =>
  request(app).post("/stripe/checkout").send({ priceId });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("BILLING_PUBLIC_PAID_TIERS", "pro");
  mocks.userId = "fixture_user";
  mocks.getUser.mockResolvedValue({ stripeCustomerId: "cus_fixture", stripeSubscriptionId: null });
  mocks.customer.mockResolvedValue("cus_fixture");
  mocks.checkout.mockResolvedValue({ url: "https://checkout.invalid/fixture" });
  mocks.list.mockResolvedValue({ data: [], has_more: false });
});
afterEach(() => vi.unstubAllEnvs());

describe("subscription checkout guard (no external I/O)", () => {
  it.each(["active", "trialing", "past_due", "unpaid", "incomplete"])("blocks %s", async status => {
    mocks.list.mockResolvedValue({ data: [{ id: "sub_fixture", status }], has_more: false });
    const response = await checkout();
    expect(response.status).toBe(409);
    expect(response.body.error).toContain("Manage subscriptions and invoices");
    expect(mocks.checkout).not.toHaveBeenCalled();
    expect(mocks.list).toHaveBeenCalledWith({ customer: "cus_fixture", status: "all", limit: 100 });
  });

  it("blocks an active subscription scheduled to cancel", async () => {
    mocks.list.mockResolvedValue({ data: [{ status: "active", cancel_at_period_end: true }], has_more: false });
    expect((await checkout()).status).toBe(409);
    expect(mocks.checkout).not.toHaveBeenCalled();
  });

  it.each(["canceled", "incomplete_expired"])("allows an ended %s subscription", async status => {
    mocks.list.mockResolvedValue({ data: [{ status }], has_more: false });
    expect((await checkout()).status).toBe(200);
    expect(mocks.checkout).toHaveBeenCalledWith(
      "cus_fixture", MONTHLY_PRICE_IDS.Pro, expect.any(String), expect.any(String), { mode: "subscription" },
    );
  });

  it("allows a new customer with no subscriptions", async () => {
    mocks.getUser.mockResolvedValue({ stripeCustomerId: null, stripeSubscriptionId: null });
    mocks.customer.mockResolvedValue("cus_new_fixture");
    expect((await checkout()).status).toBe(200);
    expect(mocks.list).toHaveBeenCalledWith({ customer: "cus_new_fixture", status: "all", limit: 100 });
  });

  it("checks subsequent Stripe pages rather than trusting an absent local pointer", async () => {
    mocks.list.mockResolvedValueOnce({ data: [{ id: "sub_ended", status: "canceled" }], has_more: true })
      .mockResolvedValueOnce({ data: [{ id: "sub_live", status: "active" }], has_more: false });
    expect((await checkout()).status).toBe(409);
    expect(mocks.list).toHaveBeenLastCalledWith({
      customer: "cus_fixture", status: "all", limit: 100, starting_after: "sub_ended",
    });
    expect(mocks.checkout).not.toHaveBeenCalled();
  });

  it("fails closed on Stripe lookup error", async () => {
    mocks.list.mockRejectedValue(new Error("fixture Stripe unavailable"));
    const response = await checkout();
    expect(response.status).toBe(503);
    expect(response.body.error).toContain("Please try again");
    expect(mocks.checkout).not.toHaveBeenCalled();
  });

  it("fails closed if a later page fails", async () => {
    mocks.list.mockResolvedValueOnce({ data: [{ id: "sub_ended", status: "canceled" }], has_more: true })
      .mockRejectedValueOnce(new Error("fixture page error"));
    expect((await checkout()).status).toBe(503);
    expect(mocks.checkout).not.toHaveBeenCalled();
  });

  it("allows pack purchases by subscribers without a subscription lookup", async () => {
    mocks.getUser.mockResolvedValue({ stripeCustomerId: "cus_fixture", stripeSubscriptionId: "sub_live" });
    mocks.list.mockResolvedValue({ data: [{ status: "active" }], has_more: false });
    expect((await checkout(CREDIT_PACK_PRICE_IDS.starter)).status).toBe(200);
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.checkout).toHaveBeenCalledWith(
      "cus_fixture", CREDIT_PACK_PRICE_IDS.starter, expect.stringContaining("/credits?success=1"),
      expect.any(String), { mode: "payment" },
    );
  });

  it.each([MONTHLY_PRICE_IDS["Pro Plus"], MONTHLY_PRICE_IDS.Max, "price_unknown"])("rejects unavailable price %s before Stripe", async price => {
    expect((await checkout(price)).status).toBe(400);
    expect(mocks.customer).not.toHaveBeenCalled();
    expect(mocks.checkout).not.toHaveBeenCalled();
  });

  it("requires authentication", async () => {
    mocks.userId = null;
    expect((await checkout()).status).toBe(401);
    expect(mocks.checkout).not.toHaveBeenCalled();
  });
});

describe("public pricing policy", () => {
  it("defaults to Free and Pro with packs", async () => {
    vi.stubEnv("BILLING_PUBLIC_PAID_TIERS", undefined);
    const response = await request(app).get("/pricing");
    expect(response.body.tiers.map((tier: { id: string }) => tier.id)).toEqual(["free", "pro"]);
    expect(response.body.creditPacks).toHaveLength(1);
  });
  it.each(["", "unknown"])("fails closed for configuration %s", async configuration => {
    vi.stubEnv("BILLING_PUBLIC_PAID_TIERS", configuration);
    expect((await request(app).get("/pricing")).body.tiers.map((tier: { id: string }) => tier.id)).toEqual(["free"]);
    expect((await checkout()).status).toBe(400);
  });
  it("supports an explicit public tier list", async () => {
    vi.stubEnv("BILLING_PUBLIC_PAID_TIERS", "pro, max");
    expect((await request(app).get("/pricing")).body.tiers.map((tier: { id: string }) => tier.id)).toEqual(["free", "pro", "max"]);
    expect((await checkout(MONTHLY_PRICE_IDS.Max)).status).toBe(200);
  });
  it("filters the legacy plans catalog too", async () => {
    mocks.listProductsWithPrices.mockResolvedValue([
      { product_id: "prod_pro", product_name: "Pro", price_id: MONTHLY_PRICE_IDS.Pro },
      { product_id: "prod_max", product_name: "Max", price_id: MONTHLY_PRICE_IDS.Max },
    ]);
    const response = await request(app).get("/stripe/plans");
    expect(response.body.plans.map((plan: { name: string }) => plan.name)).toEqual(["Pro"]);
  });
});