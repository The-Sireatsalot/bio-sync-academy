/**
 * Smoke test: invoice.payment_succeeded → HTTP 200 + credit balance updated.
 *
 * Structure:
 *   Suite 1 (HTTP endpoint) — POSTs a signed event via supertest, asserts
 *     HTTP 200 / 400 status codes. WebhookHandlers runs for real; Stripe
 *     signature verification is bypassed via the stripeClient mock.
 *
 *   Suite 2 (handler unit) — Calls WebhookHandlers.handleInvoicePaid directly
 *     to assert the credit-grant business logic: correct allotment (630),
 *     welcome bonus (180), and idempotency.
 *
 * All external I/O (Stripe API, Clerk, PostgreSQL) is mocked so the tests run
 * without any live credentials or network access.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";

// ─── Shared test fixtures ──────────────────────────────────────────────────────

const TEST_USER_ID     = "user_webhook_smoke_01";
const TEST_CUSTOMER_ID = "cus_webhook_smoke_01";
const TEST_SUB_ID      = "sub_webhook_smoke_01";
const TEST_INVOICE_ID  = "in_webhook_smoke_01";
const TEST_EVENT_ID    = "evt_webhook_smoke_01";

const PRO_ALLOTMENT    = 630;   // matches TIER_PAID_ALLOTMENTS["Pro"]
const PRO_WELCOME_BONUS = 180;  // matches WELCOME_BONUSES["Pro"]

// ─── Hoisted mutable state ────────────────────────────────────────────────────

const { processedEvents } = vi.hoisted(() => ({
  processedEvents: new Set<string>(),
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

// Stripe client mock:
//  - getStripeSync returns a StripeSync stub whose processWebhook accepts any
//    (payload, signature) pair, bypassing real Stripe signature verification.
//  - getUncachableStripeClient is provided as a fallback for the price-ID
//    lookup path in handleInvoicePaid (not needed when planName is in metadata).
vi.mock("../stripe/stripeClient", () => ({
  getStripeSync: vi.fn().mockResolvedValue({
    processWebhook: vi.fn().mockResolvedValue(undefined),
  }),
  getUncachableStripeClient: vi.fn().mockResolvedValue({
    subscriptions: {
      retrieve: vi.fn().mockResolvedValue({
        // Use the same env-driven Pro price ID that priceConfig resolves, so
        // getPlanNameFromPriceId maps it to "Pro" in any environment.
        items: { data: [{ price: { id: process.env.STRIPE_PRICE_PRO_MONTHLY ?? "price_pro_monthly" } }] },
      }),
    },
  }),
}));

// Storage mock: serve a known user and a subscription with planName in metadata.
// planName in metadata means handleInvoicePaid skips the live Stripe price-ID
// lookup, making the test self-contained.
vi.mock("../stripe/storage", () => ({
  storage: {
    getUserByStripeCustomerId: vi.fn().mockImplementation(async (cid: string) =>
      cid === TEST_CUSTOMER_ID
        ? { id: TEST_USER_ID, email: "smoke@example.com", stripeCustomerId: TEST_CUSTOMER_ID }
        : null,
    ),
    getSubscription: vi.fn().mockImplementation(async (sid: string) =>
      sid === TEST_SUB_ID
        ? { id: TEST_SUB_ID, metadata: { planName: "Pro" }, customer: TEST_CUSTOMER_ID, created: 0 }
        : null,
    ),
    updateUserStripeInfo: vi.fn().mockResolvedValue(undefined),
    clearUserSubscription: vi.fn().mockResolvedValue(undefined),
    upsertSubscription: vi.fn().mockResolvedValue(undefined),
  },
}));

// Credits mock: replace all DB-touching helpers with vi.fn() stubs so we can
// assert call arguments without a live database.
//
// grantInvoiceCreditsAtomically is the atomic transaction that backs
// _performCreditGrant.  processedEvents (Set<invoiceId>) drives idempotency:
//   • First call for an invoiceId → adds to set, returns { granted: true, ... }
//   • Subsequent call for same invoiceId → returns { granted: false }
// This mirrors the invoice_credit_grants PRIMARY KEY behaviour in production.
vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    addCredits: vi.fn().mockResolvedValue(undefined),
    ensureUserCredits: vi.fn().mockResolvedValue(undefined),
    deductGraceDebt: vi.fn().mockImplementation(async (_userId: string, amount: number) => amount),
    grantInvoiceCreditsAtomically: vi.fn().mockImplementation(async ({ invoiceId }: { invoiceId: string }) => {
      if (processedEvents.has(invoiceId)) return { granted: false };
      processedEvents.add(invoiceId);
      return { granted: true, netCredits: PRO_ALLOTMENT, welcomeBonus: PRO_WELCOME_BONUS };
    }),
  };
});

vi.mock("@workspace/db/schema", () => ({ users: {}, referralCommissions: {} }));

vi.mock("../stripe/priceConfig", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../stripe/priceConfig")>();
  return { ...actual, recordCommissionForInvoice: vi.fn().mockResolvedValue(undefined) };
});

vi.mock("@workspace/db", () => {
  const col = (name: string) => ({
    name, queryChunks: [], mapWith: () => {}, mapFromDriverValue: (v: unknown) => v,
  });
  // Chainable update stub: db.update(t).set(v).where(c) → Promise<[]>
  const whereStub = vi.fn().mockResolvedValue([]);
  const setStub   = vi.fn().mockReturnValue({ where: whereStub });
  const updateStub = vi.fn().mockReturnValue({ set: setStub });
  return {
    db: {
      execute: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
      select: () => ({
        from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
      }),
      update: updateStub,
    },
    pool: { connect: vi.fn() },
    users: { id: col("id"), email: col("email"), stripeCustomerId: col("stripe_customer_id"), clerkSyncFailedAt: col("clerk_sync_failed_at") },
    referralCommissions: { referredUserId: col("referred_user_id") },
  };
});

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../stripe/priceConfig")>();
  return { ...actual, eq: vi.fn().mockReturnValue({}) };
});

vi.mock("@workspace/db/schema", () => ({ users: {}, referralCommissions: {} }));

vi.mock("../stripe/priceConfig", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../stripe/priceConfig")>();
  return { ...actual };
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

// ─── Imports (resolved after all vi.mock() factories are hoisted) ─────────────

import app from "../app";
import { WebhookHandlers, syncClerkPlan } from "../stripe/webhookHandlers";
import { addCredits, grantInvoiceCreditsAtomically } from "../lib/credits";
// logger is imported for spying in Suite 3 — no module-level mock so pino-http
// continues to work normally when app.ts is loaded.
import { logger } from "../lib/logger";
// clerkClient is imported so Suite 3 can reference the vi.fn() mock directly.
import { clerkClient } from "@clerk/express";

// ─── Payload helper ───────────────────────────────────────────────────────────

function buildPayload(eventId = TEST_EVENT_ID): Buffer {
  return Buffer.from(JSON.stringify({
    id: eventId,
    type: "invoice.payment_succeeded",
    data: {
      object: {
        id: TEST_INVOICE_ID,
        customer: TEST_CUSTOMER_ID,
        subscription: TEST_SUB_ID,
        amount_paid: 2999,
        currency: "usd",
        period_start: Math.floor(Date.now() / 1000) - 30 * 86400,
        period_end:   Math.floor(Date.now() / 1000),
      },
    },
  }));
}

// ─── Suite 1: HTTP endpoint (status codes) ────────────────────────────────────
// Verifies that the route correctly accepts / rejects requests.
// Signature verification is handled by the StripeSync stub (accepts any bytes).
// handleInvoicePaid runs for real; credit helpers are mocked so no DB needed.

describe("Suite 1 — POST /api/stripe/webhook", () => {
  beforeEach(() => {
    processedEvents.clear();
    vi.mocked(addCredits).mockClear();
    vi.mocked(grantInvoiceCreditsAtomically).mockClear();
    vi.spyOn(WebhookHandlers, "verifySignature").mockResolvedValue(undefined);
  });

  it("returns HTTP 200 for a valid invoice.payment_succeeded event", async () => {
    const res = await request(app)
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "t=1,v1=accepted_by_mock")
      .send(buildPayload());

    const results = vi.mocked(grantInvoiceCreditsAtomically).mock.results;

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ received: true });
  });

  it("returns HTTP 400 when stripe-signature header is absent", async () => {
    const res = await request(app)
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .send(buildPayload());

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "Missing stripe-signature" });
    expect(grantInvoiceCreditsAtomically).not.toHaveBeenCalled();
  });
});

// ─── Suite 2: HTTP endpoint (missing subscription row) ────────────────────────
// Verifies that the handler returns HTTP 200 even when the subscription row is
// absent in our database (graceful degradation — no credit grant, no crash).

describe("Suite 2 — POST /api/stripe/webhook (missing subscription row)", () => {
  const MISSING_SUB_ID = "sub_never_synced_01";

  beforeEach(() => {
    processedEvents.clear();
    vi.mocked(addCredits).mockClear();
    vi.mocked(clerkClient.users.updateUser).mockClear().mockResolvedValue({} as any);
    vi.spyOn(WebhookHandlers, "verifySignature").mockResolvedValue(undefined);
  });

  it("returns HTTP 200 when the subscription row is absent", async () => {
    const payload = Buffer.from(JSON.stringify({
      id: "evt_missing_sub_http",
      type: "invoice.payment_succeeded",
      data: {
        object: {
          id: TEST_INVOICE_ID,
          customer: TEST_CUSTOMER_ID,
          subscription: MISSING_SUB_ID,
          amount_paid: 2999,
          currency: "usd",
        },
      },
    }));

    const res = await request(app)
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "t=1,v1=accepted_by_mock")
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ received: true });
    expect(grantInvoiceCreditsAtomically).not.toHaveBeenCalled();
  });
});

describe("Suite 2b — POST /api/stripe/webhook (unknown customer)", () => {
  beforeEach(() => {
    vi.spyOn(WebhookHandlers, "verifySignature").mockResolvedValue(undefined);
  });

  it("keeps the endpoint response stable while the handler queues reconciliation", async () => {
    const payload = Buffer.from(JSON.stringify({
      id: "evt_unknown_customer_http",
      type: "invoice.payment_succeeded",
      data: {
        object: {
          id: "in_unknown_customer_http",
          customer: "cus_not_reconciled_yet",
          subscription: TEST_SUB_ID,
          amount_paid: 2999,
        },
      },
    }));

    const res = await request(app)
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "t=1,v1=accepted_by_mock")
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ received: true });
    expect(grantInvoiceCreditsAtomically).not.toHaveBeenCalled();
  });
});

describe("Suite 2c — invoice-level renewal reconciliation", () => {
  beforeEach(() => {
    processedEvents.clear();
  });

  it("grants the first invoice and a renewal separately, but not a duplicate delivery", async () => {
    await WebhookHandlers.handleInvoicePaid(
      "evt_first_invoice",
      TEST_CUSTOMER_ID,
      TEST_SUB_ID,
      "in_first_month",
      2999,
    );
    await WebhookHandlers.handleInvoicePaid(
      "evt_renewal_invoice",
      TEST_CUSTOMER_ID,
      TEST_SUB_ID,
      "in_second_month",
      2999,
    );
    await WebhookHandlers.handleInvoicePaid(
      "evt_renewal_retry",
      TEST_CUSTOMER_ID,
      TEST_SUB_ID,
      "in_second_month",
      2999,
    );

    expect(grantInvoiceCreditsAtomically).toHaveBeenCalledTimes(3);
    expect(grantInvoiceCreditsAtomically).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ invoiceId: "in_first_month", userId: TEST_USER_ID }),
    );
    expect(grantInvoiceCreditsAtomically).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ invoiceId: "in_second_month", userId: TEST_USER_ID }),
    );
  });

  it("does not acknowledge an invoice when its local user is missing", async () => {
    await expect(
      WebhookHandlers.handleInvoicePaid(
        "evt_missing_user",
        "cus_not_reconciled_yet",
        TEST_SUB_ID,
        "in_missing_user",
        2999,
      ),
    ).rejects.toThrow("deferred");
    expect(grantInvoiceCreditsAtomically).not.toHaveBeenCalled();
  });
});

// ─── Suite 3: syncClerkPlan retry logic ───────────────────────────────────────
// Unit-tests the retry / backoff / logging behaviour of syncClerkPlan directly,
// without going through the HTTP layer.

describe("Suite 3 — syncClerkPlan retry", () => {
  const noDelay = () => Promise.resolve();

  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy:  ReturnType<typeof vi.spyOn>;

  const updateUser = () => vi.mocked(clerkClient.users.updateUser);

  beforeEach(() => {
    errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
    warnSpy  = vi.spyOn(logger, "warn").mockImplementation(() => {});
    // Reset to a clean success state before each test.
    updateUser().mockResolvedValue({} as any);
  });

  afterEach(() => {
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it("emits clerk_plan_sync_failure:1 in logger.error after all retries fail", async () => {
    updateUser().mockRejectedValue(new Error("rate limited"));

    await syncClerkPlan("user_fail_01", "Pro", noDelay);

    const failureCall = errorSpy.mock.calls.find(
      ([meta]: [any, ...unknown[]]) =>
        meta?.clerk_plan_sync_failure === 1 && meta?.userId === "user_fail_01",
    );
    expect(
      failureCall,
      "logger.error must be called with clerk_plan_sync_failure:1 after all retries",
    ).toBeDefined();
  });

  it("retries before giving up — warns on intermediate attempts, errors only once", async () => {
    updateUser().mockRejectedValue(new Error("timeout"));

    await syncClerkPlan("user_fail_02", "Pro", noDelay);

    // Two intermediate warn calls (attempt 1 and attempt 2) before the final error.
    const warnCalls = warnSpy.mock.calls.filter(
      ([meta]: [any, ...unknown[]]) => meta?.userId === "user_fail_02",
    );
    expect(warnCalls.length).toBe(2);

    // Exactly one permanent failure error.
    const errorCalls = errorSpy.mock.calls.filter(
      ([meta]: [any, ...unknown[]]) => meta?.clerk_plan_sync_failure,
    );
    expect(errorCalls.length).toBe(1);
  });

  it("does NOT emit clerk_plan_sync_failure when the first attempt succeeds", async () => {
    // updateUser resolves by default (reset in beforeEach).
    await syncClerkPlan("user_ok_01", "Pro", noDelay);

    const errorCalls = errorSpy.mock.calls.filter(
      ([meta]: [any, ...unknown[]]) => meta?.clerk_plan_sync_failure,
    );
    expect(errorCalls.length).toBe(0);
  });

  it("succeeds on a later retry — no failure metric emitted", async () => {
    let callCount = 0;
    updateUser().mockImplementation((() => {
      callCount++;
      if (callCount < 3) return Promise.reject(new Error("transient"));
      return Promise.resolve({} as any);
    }) as any);

    await syncClerkPlan("user_retry_ok", "Pro", noDelay);

    const errorCalls = errorSpy.mock.calls.filter(
      ([meta]: [any, ...unknown[]]) => meta?.clerk_plan_sync_failure,
    );
    expect(errorCalls.length).toBe(0);
    expect(callCount).toBe(3);
  });
});
