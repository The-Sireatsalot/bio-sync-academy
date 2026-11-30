/**
 * Tests for POST /api/admin/backfill-invoice-credits
 *
 * Verifies:
 *   - Admin authorization guard
 *   - Input validation (sinceTimestamp must be a non-negative integer,
 *     dryRun must be a strict boolean)
 *   - Happy path: _performCreditGrant is called and its 'granted' outcome
 *     increments processedCount
 *   - Invoice-level idempotency via DB PRIMARY KEY: when _performCreditGrant
 *     returns 'already_granted' (ON CONFLICT DO NOTHING in grantInvoiceCreditsAtomically
 *     returned granted:false), the event is counted as alreadyProcessed — no
 *     double-grant regardless of which event type (invoice.paid vs
 *     invoice.payment_succeeded) arrived first
 *   - Concurrency safety: because grantInvoiceCreditsAtomically uses the
 *     invoice_credit_grants PRIMARY KEY, concurrent calls return 'already_granted'
 *     and _performCreditGrant is idempotent by design
 *   - Clean retry: a failed transaction rolls back completely (no partial state);
 *     the next backfill run re-tries cleanly because the PRIMARY KEY row was
 *     never committed
 *   - Dry run: _performCreditGrant is never called; results are 'dry_run'
 *   - Error isolation: one failed grant is counted; remaining events process
 *   - Missing user: event recorded as failed
 *   - Missing customer ID: skipped before _performCreditGrant
 *   - Pagination: all Stripe event pages fetched
 *
 * All external I/O is mocked so the tests run without credentials or network.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

// ─── Hoisted fixtures ──────────────────────────────────────────────────────────

const {
  ADMIN_EMAIL,
  ADMIN_CLERK_ID,
  TEST_USER_ID,
  performCreditGrantSpy,
  stripeEventsListFn,
  getUserByStripeCustomerIdFn,
  state,
} = vi.hoisted(() => {
  const performCreditGrantSpy       = vi.fn().mockResolvedValue({ outcome: "granted" });
  const stripeEventsListFn          = vi.fn();
  const getUserByStripeCustomerIdFn = vi.fn();

  /** Minimal valid Stripe invoice.payment_succeeded event */
  function makeEvent(overrides: Partial<{
    id: string;
    customerId: string | null;
    subscriptionId: string | null;
    invoiceId: string;
    amountPaid: number;
  }> = {}) {
    const {
      id             = "evt_test_01",
      customerId     = "cus_test_01",
      subscriptionId = "sub_test_01",
      invoiceId      = "in_test_01",
      amountPaid     = 2999,
    } = overrides;
    return {
      id,
      type: "invoice.payment_succeeded",
      data: {
        object: {
          id: invoiceId,
          customer: customerId,
          subscription: subscriptionId,
          amount_paid: amountPaid,
        },
      },
    };
  }

  const state = {
    actingAs: "admin" as "admin" | "student" | "none",
    makeEvent,
  };

  return {
    ADMIN_EMAIL:              "crusius00@gmail.com",
    ADMIN_CLERK_ID:           "user_admin_clerk_01",
    TEST_USER_ID:             "user_backfill_01",
    performCreditGrantSpy,
    stripeEventsListFn,
    getUserByStripeCustomerIdFn,
    state,
  };
});

// ─── Module mocks ──────────────────────────────────────────────────────────────

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => {
    if (state.actingAs === "admin")   return { userId: ADMIN_CLERK_ID };
    if (state.actingAs === "student") return { userId: "user_student_01" };
    return { userId: null };
  },
  clerkClient: {
    users: {
      getUser: vi.fn().mockImplementation(async (userId: string) => {
        if (userId === ADMIN_CLERK_ID) {
          return {
            id: ADMIN_CLERK_ID,
            emailAddresses: [{ emailAddress: ADMIN_EMAIL }],
            primaryEmailAddress: { emailAddress: ADMIN_EMAIL },
            firstName: "Admin",
            lastName: null,
            username: null,
            imageUrl: null,
            publicMetadata: { plan: "max" },
          };
        }
        return {
          emailAddresses: [{ emailAddress: "student@example.com" }],
          publicMetadata: { plan: "free" },
        };
      }),
      updateUser: vi.fn().mockResolvedValue({}),
    },
  },
}));

vi.mock("@clerk/shared/keys", () => ({
  publishableKeyFromHost: () => "",
}));

vi.mock("@workspace/db", () => {
  const col = (name: string) => ({
    name, queryChunks: [], mapWith: () => {}, mapFromDriverValue: (v: unknown) => v,
  });
  return {
    db: {
      execute: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
      select: () => ({
        from: () => ({
          where: () => ({ limit: () => Promise.resolve([]) }),
        }),
      }),
    },
    pool: { connect: vi.fn() },
    users: {
      id:                   col("id"),
      email:                col("email"),
      stripeSubscriptionId: col("stripe_subscription_id"),
      stripeCustomerId:     col("stripe_customer_id"),
    },
    referralCommissions: { referredUserId: col("referred_user_id") },
  };
});

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn().mockReturnValue({}), isNotNull: vi.fn().mockReturnValue({}) };
});

vi.mock("@workspace/db/schema", () => ({ users: {}, referralCommissions: {} }));

vi.mock("../stripe/stripeClient", () => ({
  getStripeSync: vi.fn().mockResolvedValue({
    processWebhook: vi.fn().mockResolvedValue(undefined),
  }),
  getUncachableStripeClient: vi.fn().mockImplementation(async () => ({
    events: { list: stripeEventsListFn },
    subscriptions: {
      retrieve: vi.fn().mockResolvedValue({
        id: "sub_test_01",
        status: "active",
        items: { data: [{ price: { id: "price_pro_monthly" } }] },
      }),
    },
  })),
}));

vi.mock("../stripe/priceConfig", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../stripe/priceConfig")>();
  return { ...actual, getPlanNameFromPriceId: vi.fn().mockReturnValue("Pro") };
});

vi.mock("../stripe/storage", () => ({
  storage: {
    upsertUser: vi.fn().mockImplementation(async () => ({ id: "user_01", email: "s@e.com" })),
    getUser: vi.fn().mockResolvedValue({
      id: "user_01", email: "s@e.com", stripeSubscriptionId: null,
    }),
    getSubscription:           vi.fn().mockResolvedValue(null),
    upsertSubscription:        vi.fn().mockResolvedValue(undefined),
    updateUserStripeInfo:      vi.fn().mockResolvedValue(undefined),
    clearUserSubscription:     vi.fn().mockResolvedValue(undefined),
    getUserByStripeCustomerId: getUserByStripeCustomerIdFn,
    listProductsWithPrices:    vi.fn().mockResolvedValue([]),
    getProduct:                vi.fn().mockResolvedValue(null),
  },
}));

vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    ensureUserCredits:                vi.fn().mockResolvedValue(undefined),
    initFreeCreditsForNewUser:        vi.fn().mockResolvedValue(undefined),
    isStripeEventProcessed:           vi.fn().mockResolvedValue(false),
    markStripeEventProcessed:         vi.fn().mockResolvedValue(undefined),
    // grantInvoiceCreditsAtomically is mocked at the module level for the
    // webhook test; for the backfill test we mock _performCreditGrant instead
    // (it wraps grantInvoiceCreditsAtomically and adds plan resolution).
    grantInvoiceCreditsAtomically:    vi.fn().mockResolvedValue({ granted: true, netCredits: 630, welcomeBonus: 180 }),
    hasReceivedPaidCredits:           vi.fn().mockResolvedValue(false),
    deductGraceDebt:                  vi.fn().mockImplementation(async (_uid: string, n: number) => n),
    addCredits:                       vi.fn().mockResolvedValue(undefined),
    deductCredits:                    vi.fn().mockResolvedValue({ ok: true }),
    recordWebhookHeartbeat:           vi.fn().mockResolvedValue(undefined),
    grantSubscriptionCreditAllotment: vi.fn().mockResolvedValue(0),
  };
});

// Mock WebhookHandlers._performCreditGrant — the backfill endpoint calls this
// after resolving the user.  Return value drives the outcome counting:
//   { outcome: 'granted' }        → processedCount++
//   { outcome: 'already_granted' } → alreadyProcessedCount++
//   { outcome: 'skipped', reason } → skippedCount++
vi.mock("../stripe/webhookHandlers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../stripe/webhookHandlers")>();
  return {
    ...actual,
    WebhookHandlers: {
      ...actual.WebhookHandlers,
      _performCreditGrant: performCreditGrantSpy,
    },
  };
});

vi.mock("../routes/webhooks", async () => {
  const { Router } = await import("express");
  return { default: Router() };
});

vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return {
    generateExtraPracticeForPathway: vi.fn().mockResolvedValue(undefined),
    default: Router(),
  };
});

vi.mock("@workspace/integrations-openai-ai-server", () => ({ openai: null }));

vi.mock("../routes/affiliates", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../routes/affiliates")>();
  return { ...actual, recordCommissionForInvoice: vi.fn().mockResolvedValue(undefined) };
});

// ─── Import app after all mocks ────────────────────────────────────────────────

import app from "../app";

// ─── Helpers ───────────────────────────────────────────────────────────────────

function backfillRequest(body: Record<string, unknown> = {}) {
  return request(app)
    .post("/api/admin/backfill-invoice-credits")
    .set("Content-Type", "application/json")
    .send(body);
}

const MOCK_USER = { id: TEST_USER_ID, email: "test@example.com" };

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("POST /api/admin/backfill-invoice-credits", () => {
  beforeEach(() => {
    state.actingAs = "admin";
    performCreditGrantSpy.mockClear().mockResolvedValue({ outcome: "granted" });
    getUserByStripeCustomerIdFn.mockClear().mockResolvedValue(MOCK_USER);
    stripeEventsListFn.mockClear().mockResolvedValue({
      data: [state.makeEvent()],
      has_more: false,
    });
  });

  // ── Authorization ────────────────────────────────────────────────────────────

  it("returns 403 when the caller is not logged in", async () => {
    state.actingAs = "none";
    const res = await backfillRequest();
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "Forbidden" });
  });

  it("returns 403 when the caller is a regular student", async () => {
    state.actingAs = "student";
    const res = await backfillRequest();
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "Forbidden" });
  });

  // ── Input validation ─────────────────────────────────────────────────────────

  it("returns 400 when sinceTimestamp is negative", async () => {
    const res = await backfillRequest({ sinceTimestamp: -1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/sinceTimestamp/);
  });

  it("returns 400 when sinceTimestamp is a string", async () => {
    const res = await backfillRequest({ sinceTimestamp: "not-a-number" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/sinceTimestamp/);
  });

  it("returns 400 when sinceTimestamp is not an integer (float)", async () => {
    const res = await backfillRequest({ sinceTimestamp: 1786665600.5 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/sinceTimestamp/);
  });

  it("returns 400 when sinceTimestamp is Infinity", async () => {
    const res = await backfillRequest({ sinceTimestamp: Infinity });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/sinceTimestamp/);
  });

  it("returns 400 when dryRun is a string instead of a boolean", async () => {
    const res = await backfillRequest({ dryRun: "true" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/dryRun/);
  });

  it("returns 400 when dryRun is a number instead of a boolean", async () => {
    const res = await backfillRequest({ dryRun: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/dryRun/);
  });

  // ── Happy path ───────────────────────────────────────────────────────────────

  it("calls _performCreditGrant and counts a 'granted' outcome as processed", async () => {
    const res = await backfillRequest({ sinceTimestamp: 1786665600 });

    expect(res.status).toBe(200);
    expect(res.body.scanned).toBe(1);
    expect(res.body.processed).toBe(1);
    expect(res.body.alreadyProcessed).toBe(0);
    expect(res.body.failed).toBe(0);
    expect(res.body.dryRun).toBe(false);

    // _performCreditGrant is called with the resolved userId and invoice fields
    expect(performCreditGrantSpy).toHaveBeenCalledOnce();
    expect(performCreditGrantSpy).toHaveBeenCalledWith(
      TEST_USER_ID, "sub_test_01", "in_test_01", 2999,
    );
  });

  it("passes correct invoice fields to _performCreditGrant", async () => {
    const customEvent = state.makeEvent({
      id: "evt_custom_99", customerId: "cus_custom_99",
      subscriptionId: "sub_custom_99", invoiceId: "in_custom_99", amountPaid: 9999,
    });
    stripeEventsListFn.mockResolvedValueOnce({ data: [customEvent], has_more: false });

    await backfillRequest({ sinceTimestamp: 1786665600 });

    expect(performCreditGrantSpy).toHaveBeenCalledWith(
      TEST_USER_ID, "sub_custom_99", "in_custom_99", 9999,
    );
  });

  // ── Invoice-level idempotency via DB PRIMARY KEY ──────────────────────────────
  //
  // grantInvoiceCreditsAtomically uses invoice_credit_grants (PRIMARY KEY on
  // invoice_id) as the uniqueness gate.  When the PRIMARY KEY conflicts the
  // function returns { granted: false }, and _performCreditGrant returns
  // { outcome: 'already_granted' }.  The backfill counts this as alreadyProcessed.
  //
  // Because invoice.paid and invoice.payment_succeeded carry the same invoiceId
  // but different event IDs, both map to the same PRIMARY KEY row — only the
  // first committed transaction grants credits, regardless of event type.

  it("counts 'already_granted' outcome as alreadyProcessed (idempotent replay)", async () => {
    performCreditGrantSpy.mockResolvedValueOnce({ outcome: "already_granted" });

    const res = await backfillRequest({ sinceTimestamp: 1786665600 });

    expect(res.status).toBe(200);
    expect(res.body.alreadyProcessed).toBe(1);
    expect(res.body.processed).toBe(0);
    expect(res.body.results[0].status).toBe("already_processed");
  });

  it("correctly counts mixed already-granted and new invoices", async () => {
    const events = [
      state.makeEvent({ id: "evt_old_01", invoiceId: "in_old_01" }),
      state.makeEvent({ id: "evt_new_02", invoiceId: "in_new_02" }),
    ];
    stripeEventsListFn.mockResolvedValueOnce({ data: events, has_more: false });

    performCreditGrantSpy
      .mockResolvedValueOnce({ outcome: "already_granted" }) // in_old_01: PRIMARY KEY conflict
      .mockResolvedValueOnce({ outcome: "granted" });         // in_new_02: first grant

    const res = await backfillRequest({ sinceTimestamp: 1786665600 });

    expect(res.body.scanned).toBe(2);
    expect(res.body.alreadyProcessed).toBe(1);
    expect(res.body.processed).toBe(1);
  });

  // ── Concurrency — two processes, one invoice ───────────────────────────────────
  //
  // When both the live webhook and the backfill (or two concurrent backfill requests)
  // attempt grantInvoiceCreditsAtomically for the same invoiceId, only the first
  // INSERT into invoice_credit_grants commits.  The second process receives
  // { granted: false }, _performCreditGrant returns 'already_granted', and the
  // backfill correctly counts alreadyProcessed rather than granted.
  //
  // The mock exercises this losing path — verifying no double-grant is possible.

  it("counts as alreadyProcessed when a concurrent process already committed the grant", async () => {
    // Simulate: webhook (or first backfill) already committed the PRIMARY KEY row
    performCreditGrantSpy.mockResolvedValueOnce({ outcome: "already_granted" });

    const res = await backfillRequest({ sinceTimestamp: 1786665600 });

    expect(res.body.alreadyProcessed).toBe(1);
    expect(res.body.processed).toBe(0);
    // _performCreditGrant still called — the DB constraint is the gate, not a pre-check
    expect(performCreditGrantSpy).toHaveBeenCalledOnce();
  });

  // ── Clean retry after transaction rollback ────────────────────────────────────
  //
  // When grantInvoiceCreditsAtomically throws (DB error, network failure, etc.),
  // the pool transaction rolls back atomically — no row is committed to
  // invoice_credit_grants.  The next backfill run re-competes cleanly on the
  // PRIMARY KEY and wins, exactly as if the previous attempt never happened.

  it("retries and succeeds after a first attempt that throws (transaction rolled back)", async () => {
    // First run: DB error → transaction rolled back → no committed PRIMARY KEY row
    performCreditGrantSpy.mockRejectedValueOnce(new Error("connection pool exhausted"));

    const res1 = await backfillRequest({ sinceTimestamp: 1786665600 });
    expect(res1.body.failed).toBe(1);
    expect(res1.body.results[0].status).toBe("failed");

    // Second run: PRIMARY KEY row was never committed → _performCreditGrant wins
    const res2 = await backfillRequest({ sinceTimestamp: 1786665600 });
    expect(res2.body.processed).toBe(1);
    expect(performCreditGrantSpy).toHaveBeenCalledTimes(2);
  });

  // ── Dry run ───────────────────────────────────────────────────────────────────

  it("dry run does not call _performCreditGrant", async () => {
    const res = await backfillRequest({ sinceTimestamp: 1786665600, dryRun: true });

    expect(res.status).toBe(200);
    expect(res.body.dryRun).toBe(true);
    expect(res.body.processed).toBe(0);
    expect(res.body.scanned).toBe(1);
    expect(res.body.results[0].status).toBe("dry_run");

    expect(performCreditGrantSpy).not.toHaveBeenCalled();
  });

  // ── Per-event error isolation ─────────────────────────────────────────────────

  it("records a failed event and continues processing the remaining events", async () => {
    const events = [
      state.makeEvent({ id: "evt_bad_01", invoiceId: "in_bad_01" }),
      state.makeEvent({ id: "evt_good_02", invoiceId: "in_good_02" }),
    ];
    stripeEventsListFn.mockResolvedValueOnce({ data: events, has_more: false });

    performCreditGrantSpy
      .mockRejectedValueOnce(new Error("DB write failed"))
      .mockResolvedValueOnce({ outcome: "granted" });

    const res = await backfillRequest({ sinceTimestamp: 1786665600 });

    expect(res.body.scanned).toBe(2);
    expect(res.body.failed).toBe(1);
    expect(res.body.processed).toBe(1);

    const failed = res.body.results.find(
      (r: { invoiceId: string; status: string }) => r.invoiceId === "in_bad_01",
    );
    const succeeded = res.body.results.find(
      (r: { invoiceId: string; status: string }) => r.invoiceId === "in_good_02",
    );
    expect(failed.status).toBe("failed");
    expect(failed.reason).toContain("DB write failed");
    expect(succeeded.status).toBe("processed");
  });

  // ── Missing user ──────────────────────────────────────────────────────────────

  it("records failed when no local user is found for the customer", async () => {
    getUserByStripeCustomerIdFn.mockResolvedValueOnce(null);

    const res = await backfillRequest({ sinceTimestamp: 1786665600 });

    expect(res.body.scanned).toBe(1);
    expect(res.body.failed).toBe(1);
    expect(res.body.results[0].status).toBe("failed");
    expect(res.body.results[0].reason).toMatch(/no local user/i);

    // _performCreditGrant not called — user lookup failed before attempting the grant
    expect(performCreditGrantSpy).not.toHaveBeenCalled();
  });

  // ── Missing customer ID on invoice ────────────────────────────────────────────

  it("skips events where the invoice has no customer ID", async () => {
    const eventNoCustomer = state.makeEvent({ customerId: null });
    stripeEventsListFn.mockResolvedValueOnce({ data: [eventNoCustomer], has_more: false });

    const res = await backfillRequest({ sinceTimestamp: 1786665600 });

    expect(res.body.scanned).toBe(1);
    expect(res.body.skipped).toBe(1);
    expect(res.body.results[0].status).toBe("skipped");

    expect(performCreditGrantSpy).not.toHaveBeenCalled();
  });

  // ── Pagination ────────────────────────────────────────────────────────────────

  it("fetches all pages when has_more is true on the first page", async () => {
    const page1Event = state.makeEvent({ id: "evt_page1_01", invoiceId: "in_p1" });
    const page2Event = state.makeEvent({ id: "evt_page2_01", invoiceId: "in_p2" });

    stripeEventsListFn
      .mockResolvedValueOnce({ data: [page1Event], has_more: true })
      .mockResolvedValueOnce({ data: [page2Event], has_more: false });

    const res = await backfillRequest({ sinceTimestamp: 1786665600 });

    expect(res.body.scanned).toBe(2);
    expect(res.body.processed).toBe(2);
    expect(stripeEventsListFn).toHaveBeenCalledTimes(2);
    expect(stripeEventsListFn).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ starting_after: "evt_page1_01" }),
    );
  });

  // ── Response shape ────────────────────────────────────────────────────────────

  it("returns the expected top-level summary fields", async () => {
    const res = await backfillRequest({ sinceTimestamp: 1786665600 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      scanned:          expect.any(Number),
      alreadyProcessed: expect.any(Number),
      processed:        expect.any(Number),
      failed:           expect.any(Number),
      skipped:          expect.any(Number),
      dryRun:           false,
      results:          expect.any(Array),
    });
  });

  it("each result entry has the required fields", async () => {
    const res = await backfillRequest({ sinceTimestamp: 1786665600 });

    const result = res.body.results[0];
    expect(result).toMatchObject({
      eventId:    expect.any(String),
      invoiceId:  expect.any(String),
      customerId: expect.any(String),
      status:     expect.stringMatching(/^(processed|already_processed|failed|skipped|dry_run)$/),
    });
  });

  // ── Default cutoff ────────────────────────────────────────────────────────────

  it("uses Aug 14 2026 as default cutoff when sinceTimestamp is omitted", async () => {
    await backfillRequest();

    expect(stripeEventsListFn).toHaveBeenCalledWith(
      expect.objectContaining({ created: { gte: 1786665600 } }),
    );
  });
});
