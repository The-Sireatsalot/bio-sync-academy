/**
 * Route-level integration test: verifies heartbeat ordering in the
 * POST /api/stripe/webhook handler.
 *
 * Key assertions:
 *  A) Valid signature + processWebhook throws  →  heartbeat written, 500 returned
 *  B) Invalid signature (verifySignature throws)  →  heartbeat NOT written, 400 returned
 *  C) Valid signature + processWebhook succeeds  →  heartbeat written, 200 returned
 *
 * WebhookHandlers methods are mocked so we control pass/fail independently.
 * All DB I/O is mocked — no live credentials needed.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

// ─── Hoisted mocks state ──────────────────────────────────────────────────────

const { heartbeatCalls } = vi.hoisted(() => ({
  heartbeatCalls: { count: 0 },
}));

// ─── Module mocks ─────────────────────────────────────────────────────────────

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: null }),
  clerkClient: { users: { updateUser: vi.fn().mockResolvedValue({}) } },
}));

vi.mock("@clerk/shared/keys", () => ({
  publishableKeyFromHost: () => "",
}));

// WebhookHandlers: verifySignature and processWebhook are independently
// controlled per-test via mockReset / mockImplementation below.
vi.mock("../stripe/webhookHandlers", () => ({
  WebhookHandlers: {
    verifySignature: vi.fn().mockResolvedValue(undefined),
    processWebhook:  vi.fn().mockResolvedValue(undefined),
    handleInvoicePaid:        vi.fn().mockResolvedValue(undefined),
    handleCheckoutCompleted:  vi.fn().mockResolvedValue(undefined),
    handleSubscriptionDeleted: vi.fn().mockResolvedValue(undefined),
    handleSubscriptionUpdated: vi.fn().mockResolvedValue(undefined),
  },
}));

// Credits: track recordWebhookHeartbeat calls; stub everything else.
vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    recordWebhookHeartbeat: vi.fn().mockImplementation(async () => {
      heartbeatCalls.count++;
    }),
    ensureUserCredits:         vi.fn().mockResolvedValue(undefined),
    initFreeCreditsForNewUser: vi.fn().mockResolvedValue(undefined),
    isStripeEventProcessed:    vi.fn().mockResolvedValue(false),
    markStripeEventProcessed:  vi.fn().mockResolvedValue(undefined),
    hasReceivedPaidCredits:    vi.fn().mockResolvedValue(false),
    deductGraceDebt:           vi.fn().mockImplementation(async (_uid: string, amount: number) => amount),
    addCredits:                vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("../stripe/storage", () => ({
  storage: {
    getUserByStripeCustomerId: vi.fn().mockResolvedValue(null),
    getSubscription:           vi.fn().mockResolvedValue(null),
    updateUserStripeInfo:      vi.fn().mockResolvedValue(undefined),
    clearUserSubscription:     vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("../routes/affiliates", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../routes/affiliates")>();
  return { ...actual, recordCommissionForInvoice: vi.fn().mockResolvedValue(undefined) };
});

vi.mock("../routes/webhooks", async () => {
  const { Router } = await import("express");
  return { default: Router() };
});

vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return { generateExtraPracticeForPathway: vi.fn().mockResolvedValue(undefined), default: Router() };
});

vi.mock("@workspace/integrations-openai-ai-server", () => ({ openai: null }));

vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    select: () => ({ from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }) }),
  },
  pool: { connect: vi.fn() },
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn().mockReturnValue({}) };
});

vi.mock("@workspace/db/schema", () => ({ users: {}, referralCommissions: {} }));

vi.mock("../stripe/priceConfig", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../stripe/priceConfig")>();
  return { ...actual };
});

// ─── Imports (after all vi.mock factories) ────────────────────────────────────

import app from "../app";
import { WebhookHandlers } from "../stripe/webhookHandlers";
import { recordWebhookHeartbeat } from "../lib/credits";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildPayload(type = "customer.subscription.created"): Buffer {
  return Buffer.from(JSON.stringify({
    id: `evt_test_${Date.now()}`,
    type,
    data: { object: { id: "sub_test", customer: "cus_test" } },
  }));
}

// ─── Suite 3: heartbeat ordering ─────────────────────────────────────────────

describe("Suite 3 — webhook route heartbeat ordering", () => {
  beforeEach(() => {
    heartbeatCalls.count = 0;
    vi.mocked(WebhookHandlers.verifySignature).mockReset().mockResolvedValue(undefined);
    vi.mocked(WebhookHandlers.processWebhook).mockReset().mockResolvedValue(undefined);
    vi.mocked(recordWebhookHeartbeat).mockReset().mockImplementation(async () => {
      heartbeatCalls.count++;
    });
  });

  it(
    "A) writes heartbeat even when processWebhook fails — valid delivery must always be recorded",
    async () => {
      // Signature verifies OK but sync processing throws
      vi.mocked(WebhookHandlers.processWebhook).mockRejectedValueOnce(new Error("DB unavailable"));

      const res = await request(app)
        .post("/api/stripe/webhook")
        .set("Content-Type", "application/json")
        .set("stripe-signature", "t=1,v1=valid_sig")
        .send(buildPayload());

      expect(res.status).toBe(500);
      expect(heartbeatCalls.count).toBe(1);
    },
  );

  it(
    "B) does NOT write heartbeat when signature verification fails — invalid delivery is not recorded",
    async () => {
      vi.mocked(WebhookHandlers.verifySignature).mockRejectedValueOnce(
        new Error("No signatures found matching the expected signature for payload"),
      );

      const res = await request(app)
        .post("/api/stripe/webhook")
        .set("Content-Type", "application/json")
        .set("stripe-signature", "t=1,v1=bad_sig")
        .send(buildPayload());

      expect(res.status).toBe(400);
      expect(heartbeatCalls.count).toBe(0);
    },
  );

  it(
    "C) writes heartbeat and returns 200 when both verification and processing succeed",
    async () => {
      const res = await request(app)
        .post("/api/stripe/webhook")
        .set("Content-Type", "application/json")
        .set("stripe-signature", "t=1,v1=valid_sig")
        .send(buildPayload());

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ received: true });
      expect(heartbeatCalls.count).toBe(1);
    },
  );

  it(
    "D) does NOT write heartbeat when stripe-signature header is absent",
    async () => {
      const res = await request(app)
        .post("/api/stripe/webhook")
        .set("Content-Type", "application/json")
        .send(buildPayload());

      expect(res.status).toBe(400);
      expect(heartbeatCalls.count).toBe(0);
    },
  );

  it(
    "E) rejects malformed signed payloads with 400 before sync or heartbeat",
    async () => {
      const res = await request(app)
        .post("/api/stripe/webhook")
        .set("Content-Type", "application/json")
        .set("stripe-signature", "t=1,v1=valid_sig")
        .send("{not-json");

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Malformed Stripe webhook payload" });
      expect(heartbeatCalls.count).toBe(0);
      expect(WebhookHandlers.processWebhook).not.toHaveBeenCalled();
    },
  );
});
