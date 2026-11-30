import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import cancellationA from "./fixtures/subscription-cancellation-a.json";
import cancellationB from "./fixtures/subscription-cancellation-b.json";

const { decisions } = vi.hoisted(() => ({ decisions: vi.fn() }));
vi.mock("../lib/logger", () => ({
  logger: { info: decisions, warn: vi.fn(), error: vi.fn(), child: () => ({ info: vi.fn(), error: vi.fn() }) },
}));
vi.mock("pino-http", () => ({
  default: () => (req: { log: unknown }, _res: unknown, next: () => void) => {
    req.log = { info: decisions, warn: vi.fn(), error: vi.fn() };
    next();
  },
}));
vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: null }),
  clerkClient: { users: { updateUser: vi.fn().mockResolvedValue({}) } },
}));
vi.mock("@clerk/shared/keys", () => ({ publishableKeyFromHost: () => "" }));
vi.mock("../stripe/stripeClient", () => ({
  getStripeSync: vi.fn(),
  getUncachableStripeClient: vi.fn().mockResolvedValue({
    invoices: { retrieveUpcoming: vi.fn().mockRejectedValue(new Error("No upcoming invoice")) },
  }),
}));
vi.mock("../stripe/storage", () => ({
  storage: {
    getSubscription: vi.fn().mockResolvedValue({ customer: "cus_fixture_1" }),
    getUserByStripeCustomerId: vi.fn().mockResolvedValue({ id: "user_fixture" }),
  },
}));
vi.mock("../lib/credits", async (importOriginal) => ({
  ...await importOriginal<typeof import("../lib/credits")>(),
  addCredits: vi.fn().mockResolvedValue(undefined),
  ensureUserCredits: vi.fn().mockResolvedValue(undefined),
  recordWebhookHeartbeat: vi.fn().mockResolvedValue(undefined),
  isStripeEventProcessed: vi.fn().mockResolvedValue(false),
  markStripeEventProcessed: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../stripe/priceConfig", async (importOriginal) => ({
  ...await importOriginal<typeof import("../stripe/priceConfig")>(),
  PRICE_ID_TO_PLAN_NAME: {
    price_1Tm1xjEGVtq0gp7kPmQbbh99: "Pro",
    price_fixture_plus: "Pro Plus",
    price_fixture_max: "Max",
  },
}));
vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn().mockResolvedValue({ rows: [] }),
    select: () => ({ from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }) }),
    update: () => ({ set: () => ({ where: () => Promise.resolve([]) }) }),
  },
  pool: { connect: vi.fn() },
  users: { id: {}, clerkSyncFailedAt: {} },
}));
vi.mock("@workspace/db/schema", () => ({ users: {}, referralCommissions: {} }));
vi.mock("../routes/webhooks", async () => ({ default: (await import("express")).Router() }));
vi.mock("../routes/extraPractice", async () => ({
  default: (await import("express")).Router(), generateExtraPracticeForPathway: vi.fn(),
}));
vi.mock("@workspace/integrations-openai-ai-server", () => ({ openai: null }));

import app from "../app";
import { WebhookHandlers } from "../stripe/webhookHandlers";
import { addCredits } from "../lib/credits";
import { clerkClient } from "@clerk/express";

type EventFixture = typeof cancellationA;
function eventWith(previous: Record<string, unknown>, price = "price_1Tm1xjEGVtq0gp7kPmQbbh99"): EventFixture {
  const event = structuredClone(cancellationA);
  event.data.previous_attributes = previous as EventFixture["data"]["previous_attributes"];
  const item = event.data.object.items.data[0];
  item.price.id = price;
  item.plan.id = price;
  event.data.object.plan.id = price;
  if (price === "price_fixture_plus") {
    item.price.unit_amount = 5999;
    item.price.unit_amount_decimal = "5999";
    item.price.product = "prod_fixture_plus";
    for (const plan of [item.plan, event.data.object.plan]) {
      plan.amount = 5999;
      plan.amount_decimal = "5999";
      plan.product = "prod_fixture_plus";
    }
  }
  return event;
}
async function deliver(event: EventFixture | typeof cancellationB, expectedDecision = "skipped") {
  const response = await request(app).post("/api/stripe/webhook")
    .set("stripe-signature", "fixture_signature").set("Content-Type", "application/json").send(JSON.stringify(event));
  expect(response.status).toBe(200);
  const logs = decisions.mock.calls.filter(call => call[1] === "Stripe subscription.updated decision");
  expect(logs).toHaveLength(1);
  expect(logs[0][0]).toEqual(expect.objectContaining({ decision: expectedDecision }));
  expect(JSON.stringify(logs[0][0])).not.toMatch(/\b(?:cus|sub|pm|evt|price|prod|si|in)_|user_fixture|@/);
}
describe("subscription.updated credit decisions (all external I/O mocked)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Date, "now").mockReturnValue(cancellationA.created * 1000);
    vi.spyOn(WebhookHandlers, "verifySignature").mockResolvedValue(undefined);
    vi.spyOn(WebhookHandlers, "processWebhook").mockResolvedValue(undefined);
  });
  afterEach(() => vi.restoreAllMocks());
  it.each([["(a) real cancellation scheduling", cancellationA], ["(b) real cancellation feedback", cancellationB]])(
    "%s must grant no credits", async (_name, event) => {
      await deliver(event);
      const amounts = vi.mocked(addCredits).mock.calls.map(call => call[1]);
      // The assertion message records the old bug's actual amount before the fix.
      expect(amounts, `observed credit grants: ${JSON.stringify(amounts)}`).toEqual([]);
      expect(clerkClient.users.updateUser).not.toHaveBeenCalled();
    },
  );
  it.each([
    ["(c) reactivation", { cancel_at_period_end: true, cancel_at: 1793760930, canceled_at: 1791082830 }],
    ["(d) payment method", { default_payment_method: "pm_fixture_previous" }],
    ["(e) renewal without price", { items: { data: [{ current_period_start: 1790000000, current_period_end: 1791082530 }] } }],
  ])("%s grants no credits", async (_name, previous) => {
    await deliver(eventWith(previous));
    expect(addCredits).not.toHaveBeenCalled();
    expect(clerkClient.users.updateUser).not.toHaveBeenCalled();
  });
  it("(f) explicit Pro -> Pro Plus upgrade with BOTH previous price representations still grants", async () => {
    const previous = structuredClone(cancellationA.data.object.items);
    await deliver(eventWith({ items: previous, plan: structuredClone(cancellationA.data.object.plan) }, "price_fixture_plus"), "granted");
    expect(addCredits).toHaveBeenCalledTimes(1);
    expect(addCredits).toHaveBeenCalledWith("user_fixture", 1620, "prorated_upgrade", false, expect.any(Object));
  });
  it("(g) downgrade grants nothing", async () => {
    await deliver(eventWith({ items: { data: [{ price: { id: "price_fixture_plus" } }] } }));
    expect(addCredits).not.toHaveBeenCalled();
    expect(clerkClient.users.updateUser).not.toHaveBeenCalled();
  });
  it("supports previous_attributes.plan.id without previous items", async () => {
    await deliver(eventWith({ plan: { id: cancellationA.data.object.plan.id } }, "price_fixture_plus"), "granted");
    expect(addCredits).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["unknown previous", "price_unknown", "price_fixture_plus"],
    ["unknown current", cancellationA.data.object.plan.id, "price_unknown"],
  ])("rejects %s price", async (_name, previous, current) => {
    await deliver(eventWith({ plan: { id: previous } }, current), "rejected");
    expect(addCredits).not.toHaveBeenCalled();
  });
  it("unchanged explicit price grants nothing", async () => {
    await deliver(eventWith({ plan: { id: cancellationA.data.object.plan.id } }));
    expect(addCredits).not.toHaveBeenCalled();
  });
  it("supports an explicit previous item price without previous plan", async () => {
    await deliver(eventWith({ items: { data: [{ price: { id: cancellationA.data.object.plan.id } }] } }, "price_fixture_plus"), "granted");
    expect(addCredits).toHaveBeenCalledTimes(1);
  });
  it("an already processed upgrade reports skipped, not granted", async () => {
    const { isStripeEventProcessed } = await import("../lib/credits");
    vi.mocked(isStripeEventProcessed).mockResolvedValueOnce(true);
    await deliver(eventWith({ plan: { id: cancellationA.data.object.plan.id } }, "price_fixture_plus"));
    expect(addCredits).not.toHaveBeenCalled();
  });
  it("a business failure still returns 500 with one sanitized decision", async () => {
    vi.mocked(addCredits).mockRejectedValueOnce(new Error("fixture database failure"));
    const response = await request(app).post("/api/stripe/webhook")
      .set("stripe-signature", "fixture_signature").set("Content-Type", "application/json")
      .send(JSON.stringify(eventWith({ plan: { id: cancellationA.data.object.plan.id } }, "price_fixture_plus")));
    expect(response.status).toBe(500);
    const logs = decisions.mock.calls.filter(call => call[1] === "Stripe subscription.updated decision");
    expect(logs).toHaveLength(1);
    expect(logs[0][0]).toEqual({ eventType: "customer.subscription.updated", decision: "skipped", reason: "handler_failed" });
  });
  it("a failure after the credit write reports granted truthfully but still returns 500", async () => {
    const { markStripeEventProcessed } = await import("../lib/credits");
    vi.mocked(markStripeEventProcessed).mockRejectedValueOnce(new Error("fixture marker failure"));
    const response = await request(app).post("/api/stripe/webhook")
      .set("stripe-signature", "fixture_signature").set("Content-Type", "application/json")
      .send(JSON.stringify(eventWith({ plan: { id: cancellationA.data.object.plan.id } }, "price_fixture_plus")));
    expect(response.status).toBe(500);
    expect(addCredits).toHaveBeenCalledTimes(1);
    const logs = decisions.mock.calls.filter(call => call[1] === "Stripe subscription.updated decision");
    expect(logs).toHaveLength(1);
    expect(logs[0][0]).toEqual({ eventType: "customer.subscription.updated", decision: "granted", reason: "higher_allotment" });
  });
});