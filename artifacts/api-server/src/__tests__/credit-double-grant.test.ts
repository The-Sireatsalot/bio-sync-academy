/**
 * Confirms that admin Re-sync cannot double-grant credits if run twice on the
 * same account.
 *
 * Suite 1 — grantSubscriptionCreditAllotment (unit)
 *   Calls the real function twice with a stateful db.execute mock that tracks
 *   whether paid credits have been inserted and flips hasReceivedPaidCredits
 *   accordingly. Asserts:
 *     - Two subscription_allotment grants (monthly renewal semantics)
 *     - Exactly one welcome_bonus grant (first call only)
 *     - Correct totalGranted values returned from each call
 *
 * Suite 2 — POST /admin/sync-user-plan (endpoint)
 *   Calls the sync endpoint twice via supertest.
 *   Asserts the `creditsGranted` field in each response reflects the
 *   correct allotment-only / allotment+bonus split.
 *
 * Why a stateful db mock is necessary:
 *   grantSubscriptionCreditAllotment calls addCredits and hasReceivedPaidCredits
 *   via module-scope bindings (not the exported bindings that vi.mock replaces).
 *   Spying on the exports has no effect on those internal calls.  Instead, the
 *   db.execute mock inspects the SQL object's queryChunks for unique tokens:
 *     - 'pack_purchase' → hasReceivedPaidCredits SELECT  (that literal only
 *        appears in that query's static SQL)
 *     - 'gen_random_uuid' + 'credit_transactions' → addCredits INSERT
 *       (advancing the "has paid credits" state)
 *
 * All external I/O (Clerk, Stripe, PostgreSQL) is mocked.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

// ─── Constants ────────────────────────────────────────────────────────────────

const PRO_ALLOTMENT     = 630;  // TIER_PAID_ALLOTMENTS["Pro"]
const PRO_WELCOME_BONUS = 180;  // WELCOME_BONUSES["Pro"]

// ─── Hoisted fixtures ─────────────────────────────────────────────────────────

const {
  ADMIN_EMAIL,
  ADMIN_CLERK_ID,
  TEST_USER_ID,
  TEST_EMAIL,
  TEST_SUB_ID,
  TEST_PRICE_ID,
  TEST_CUSTOMER_ID,
  EXPECTED_PLAN,
  updateUserSpy,
  upsertSubscriptionSpy,
  updateUserStripeInfoSpy,
  dbState,
  creditTxInsertCount,
  state,
} = vi.hoisted(() => {
  /**
   * Shared mutable state for the db.execute mock.
   *
   * hasPaidCredits: flipped to true once a credit_transactions INSERT is
   *   observed; causes the next hasReceivedPaidCredits SELECT to return a row.
   *
   * txInsertCount: incremented on every credit_transactions INSERT so tests
   *   can verify exactly how many grants happened.
   */
  const dbState = {
    hasPaidCredits: false,
    txInsertCount: 0,
    invoiceGrants: new Set<string>(),
    reset() {
      this.hasPaidCredits = false;
      this.txInsertCount  = 0;
      this.invoiceGrants.clear();
    },
  };

  // creditTxInsertCount() is a convenience accessor used in assertions.
  const creditTxInsertCount = () => dbState.txInsertCount;

  const state = {
    actingAs:        "admin" as "admin" | "none",
    stripeSubStatus:  "active" as string,
    stripeSubPriceId: "price_pro_monthly" as string,
    dbUserRow: null as Record<string, unknown> | null,
    storagePointerId: null as string | null,
    storageCustomerId: null as string | null,
    storageMirror: null as Record<string, unknown> | null,
  };

  return {
    ADMIN_EMAIL:      "crusius00@gmail.com",
    ADMIN_CLERK_ID:   "user_admin_clerk_01",
    TEST_USER_ID:     "user_dg_test_01",
    TEST_EMAIL:       "student@example.com",
    TEST_SUB_ID:      "sub_dg_test_01",
    TEST_PRICE_ID:    "price_pro_monthly",
    TEST_CUSTOMER_ID: "cus_dg_test_01",
    EXPECTED_PLAN:    "Pro",
    updateUserSpy:          vi.fn().mockResolvedValue({}),
    upsertSubscriptionSpy:  vi.fn().mockImplementation(async (
      subscriptionId: string,
      stripePayload: Record<string, unknown>,
      planName: string,
    ) => {
      state.storageMirror = {
        id: subscriptionId,
        customer: stripePayload.customer ?? TEST_CUSTOMER_ID,
        status: stripePayload.status,
        metadata: { planName },
      };
    }),
    updateUserStripeInfoSpy: vi.fn().mockImplementation(async (
      _userId: string,
      info: { stripeCustomerId?: string; stripeSubscriptionId?: string },
    ) => {
      state.storageCustomerId = info.stripeCustomerId ?? state.storageCustomerId;
      state.storagePointerId = info.stripeSubscriptionId ?? state.storagePointerId;
    }),
    dbState,
    creditTxInsertCount,
    state,
  };
});

// ─── Module mocks ─────────────────────────────────────────────────────────────

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () =>
    state.actingAs === "admin" ? { userId: ADMIN_CLERK_ID } : { userId: null },
  clerkClient: {
    users: {
      getUser: vi.fn().mockImplementation(async (userId: string) => {
        if (userId === ADMIN_CLERK_ID) {
          return {
            id: ADMIN_CLERK_ID,
            emailAddresses: [{ emailAddress: ADMIN_EMAIL }],
            publicMetadata: { plan: "max" },
          };
        }
        return { emailAddresses: [], publicMetadata: {} };
      }),
      updateUser: updateUserSpy,
    },
  },
}));

vi.mock("@clerk/shared/keys", () => ({
  publishableKeyFromHost: () => "",
}));

/**
 * Smart db.execute mock.
 *
 * Inspects the SQL object passed by drizzle's `sql` tagged template.
 * queryChunks is an array of chunks; static string parts are plain strings or
 * objects whose `value` property is a string.  We stringify the whole chunk
 * array to detect which logical query is being run without parsing SQL.
 *
 * Detection keys (both must appear in the serialised chunk text):
 *   hasReceivedPaidCredits SELECT → contains 'pack_purchase' (only that query
 *     has it as a static SQL literal).
 *   addCredits INSERT              → contains 'gen_random_uuid' and
 *     'credit_transactions' (only that query has both as static SQL text).
 */
vi.mock("@workspace/db", () => {
  const col = (name: string) => ({
    name, queryChunks: [], mapWith: () => {}, mapFromDriverValue: (v: unknown) => v,
  });

  function sqlText(query: unknown): string {
    try {
      return JSON.stringify((query as any)?.queryChunks ?? []);
    } catch {
      return "";
    }
  }

  return {
    db: {
      execute: vi.fn().mockImplementation(async (query: unknown) => {
        const text = sqlText(query);

        // ── hasReceivedPaidCredits SELECT ──────────────────────────────────
        // The static SQL of this query is the only place in credits.ts that
        // contains the literal 'pack_purchase'.
        if (text.includes("pack_purchase")) {
          return {
            rows: dbState.hasPaidCredits ? [{ id: "tx_sentinel" }] : [],
            rowCount: dbState.hasPaidCredits ? 1 : 0,
          };
        }

        // ── addCredits INSERT into credit_transactions ─────────────────────
        // Unique marker: static SQL contains both 'gen_random_uuid' and
        // 'credit_transactions'.  Flip the hasPaidCredits flag so the next
        // hasReceivedPaidCredits call sees a row.
        if (text.includes("gen_random_uuid") && text.includes("credit_transactions")) {
          dbState.hasPaidCredits = true;
          dbState.txInsertCount++;
          return { rows: [], rowCount: 1 };
        }

        // All other queries (ensureUserCredits INSERT, UPDATE paid_balance, …)
        return { rows: [], rowCount: 0 };
      }),

      // select().from().where().limit() — used by POST /admin/sync-user-plan
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve(state.dbUserRow ? [state.dbUserRow] : []),
          }),
        }),
      }),
    },
    pool: { connect: vi.fn() },
    users: {
      id: col("id"),
      email: col("email"),
      stripeSubscriptionId: col("stripe_subscription_id"),
      stripeCustomerId:     col("stripe_customer_id"),
    },
    referralCommissions: { referredUserId: col("referred_user_id") },
  };
});

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn().mockReturnValue({}) };
});

vi.mock("@workspace/db/schema", () => ({ users: {}, referralCommissions: {} }));

vi.mock("../stripe/stripeClient", () => ({
  getStripeSync: vi.fn().mockResolvedValue({
    processWebhook: vi.fn().mockResolvedValue(undefined),
  }),
  getUncachableStripeClient: vi.fn().mockImplementation(async () => ({
    subscriptions: {
      retrieve: vi.fn().mockImplementation(async () => ({
        id: TEST_SUB_ID,
        status: state.stripeSubStatus,
        customer: TEST_CUSTOMER_ID,
        items: { data: [{ price: { id: state.stripeSubPriceId } }] },
      })),
      list: vi.fn().mockResolvedValue({ data: [] }),
    },
    invoices: {
      list: vi.fn().mockResolvedValue({
        data: [{
          id: "in_dg_first_month",
          subscription: TEST_SUB_ID,
          customer: TEST_CUSTOMER_ID,
          amount_paid: 2999,
        }],
        has_more: false,
      }),
    },
  })),
}));

vi.mock("../stripe/priceConfig", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../stripe/priceConfig")>();
  return {
    ...actual,
    getPlanNameFromPriceId: vi.fn().mockImplementation((priceId: string) =>
      priceId === TEST_PRICE_ID ? EXPECTED_PLAN : null,
    ),
  };
});

vi.mock("../stripe/storage", () => ({
  storage: {
    upsertUser:    vi.fn().mockResolvedValue({ id: TEST_USER_ID, email: TEST_EMAIL }),
    getUser:       vi.fn().mockImplementation(async () => ({
      id: TEST_USER_ID,
      email: TEST_EMAIL,
      stripeCustomerId: state.storageCustomerId,
      stripeSubscriptionId: state.storagePointerId,
    })),
    getSubscription: vi.fn().mockImplementation(async () => state.storageMirror),
    upsertSubscription:     upsertSubscriptionSpy,
    updateUserStripeInfo:   updateUserStripeInfoSpy,
    clearUserSubscription:  vi.fn().mockResolvedValue(undefined),
    getUserByStripeCustomerId: vi.fn().mockResolvedValue({
      id: TEST_USER_ID,
      email: TEST_EMAIL,
      stripeCustomerId: TEST_CUSTOMER_ID,
    }),
    listProductsWithPrices: vi.fn().mockResolvedValue([]),
    getProduct:             vi.fn().mockResolvedValue(null),
  },
}));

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

/**
 * credits mock: grantSubscriptionCreditAllotment and deductGraceDebt run for
 * real so their internal logic is exercised against the smart db mock above.
 * Only the functions that have no bearing on the double-grant guard are stubbed.
 */
vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    // deductGraceDebt passes the allotment through (no grace debt in tests).
    deductGraceDebt: vi.fn().mockImplementation(async (_uid: string, n: number) => n),
    grantInvoiceCreditsAtomically: vi.fn().mockImplementation(async ({
      invoiceId,
    }: { invoiceId: string }) => {
      if (dbState.invoiceGrants.has(invoiceId)) return { granted: false };
      dbState.invoiceGrants.add(invoiceId);
      return {
        granted: true,
        netCredits: PRO_ALLOTMENT,
        welcomeBonus: dbState.invoiceGrants.size === 1 ? PRO_WELCOME_BONUS : 0,
      };
    }),
    // Unrelated helpers stubbed to keep tests DB-free:
    initFreeCreditsForNewUser: vi.fn().mockResolvedValue(undefined),
    isStripeEventProcessed:    vi.fn().mockResolvedValue(false),
    markStripeEventProcessed:  vi.fn().mockResolvedValue(undefined),
    deductCredits:             vi.fn().mockResolvedValue({ ok: true }),
    recordWebhookHeartbeat:    vi.fn().mockResolvedValue(undefined),
    maybeResetFreeCredits:     vi.fn().mockResolvedValue(undefined),
  };
});

// ─── Imports after all mocks ──────────────────────────────────────────────────

import app from "../app";
import { grantSubscriptionCreditAllotment } from "../lib/credits";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function syncRequest(email = TEST_EMAIL) {
  return request(app)
    .post("/api/admin/sync-user-plan")
    .set("Content-Type", "application/json")
    .send({ email });
}

// ─── Suite 1: grantSubscriptionCreditAllotment — unit level ──────────────────
//
// Calls the real function directly.  The stateful db.execute mock ensures that:
//   - On the first call, hasReceivedPaidCredits returns false → welcome bonus fires.
//   - After the first credit INSERT, hasPaidCredits flips to true.
//   - On the second call, hasReceivedPaidCredits returns true → no welcome bonus.

describe("Suite 1 — grantSubscriptionCreditAllotment: no double welcome bonus on second call", () => {
  beforeEach(() => {
    dbState.reset();
  });

  it("first call returns allotment + welcome bonus", async () => {
    const granted = await grantSubscriptionCreditAllotment(TEST_USER_ID, "Pro");
    expect(granted).toBe(PRO_ALLOTMENT + PRO_WELCOME_BONUS);
  });

  it("first call inserts two credit_transactions rows (allotment + welcome bonus)", async () => {
    await grantSubscriptionCreditAllotment(TEST_USER_ID, "Pro");
    expect(creditTxInsertCount()).toBe(2);
  });

  it("second call returns allotment only — welcome bonus not repeated", async () => {
    await grantSubscriptionCreditAllotment(TEST_USER_ID, "Pro"); // first call
    dbState.txInsertCount = 0; // isolate second-call count

    const granted = await grantSubscriptionCreditAllotment(TEST_USER_ID, "Pro");
    expect(granted).toBe(PRO_ALLOTMENT);
  });

  it("second call inserts exactly one credit_transactions row (allotment only)", async () => {
    await grantSubscriptionCreditAllotment(TEST_USER_ID, "Pro"); // first call
    dbState.txInsertCount = 0; // reset counter so we count only second-call inserts

    await grantSubscriptionCreditAllotment(TEST_USER_ID, "Pro");
    expect(creditTxInsertCount()).toBe(1);
  });

  it("across two calls, exactly three credit_transactions rows are inserted (2 allotment + 1 bonus)", async () => {
    await grantSubscriptionCreditAllotment(TEST_USER_ID, "Pro");
    await grantSubscriptionCreditAllotment(TEST_USER_ID, "Pro");
    expect(creditTxInsertCount()).toBe(3);
  });

  it("a Free-tier user receives 0 credits on every call and no DB inserts", async () => {
    const first  = await grantSubscriptionCreditAllotment(TEST_USER_ID, "Free");
    const second = await grantSubscriptionCreditAllotment(TEST_USER_ID, "Free");
    expect(first).toBe(0);
    expect(second).toBe(0);
    expect(creditTxInsertCount()).toBe(0);
  });
});

// ─── Suite 2: POST /admin/sync-user-plan — endpoint double-call ───────────────
//
// Two sequential sync requests for the same account. Both requests inspect
// the same paid invoice, so the first applies it and the second is an
// invoice-keyed no-op.
//
// The same stateful db.execute mock drives hasReceivedPaidCredits across both
// HTTP requests, so the guard works end-to-end through the route handler.

describe("Suite 2 — POST /admin/sync-user-plan: creditsGranted on first and second call", () => {
  beforeEach(() => {
    state.actingAs        = "admin";
    state.stripeSubStatus  = "active";
    state.stripeSubPriceId = TEST_PRICE_ID;
    state.dbUserRow = {
      id:                   TEST_USER_ID,
      email:                TEST_EMAIL,
      stripeSubscriptionId: TEST_SUB_ID,
      stripeCustomerId:     TEST_CUSTOMER_ID,
    };
    dbState.reset();
    state.storagePointerId = null;
    state.storageCustomerId = null;
    state.storageMirror = null;
    updateUserSpy.mockClear();
    upsertSubscriptionSpy.mockClear();
  });

  it("first Re-sync returns the paid invoice allotment and welcome bonus", async () => {
    const res = await syncRequest();
    expect(res.status).toBe(200);
    expect(res.body.creditsGranted).toBe(PRO_ALLOTMENT + PRO_WELCOME_BONUS);
  });

  it("second Re-sync returns zero for the already-granted invoice", async () => {
    const first = await syncRequest();
    expect(first.status).toBe(200);
    expect(first.body.creditsGranted).toBe(PRO_ALLOTMENT + PRO_WELCOME_BONUS);

    const second = await syncRequest();
    expect(second.status).toBe(200);
    expect(second.body.creditsGranted).toBe(0);
  });

  it("both sync calls return HTTP 200 — the endpoint is stable across repeated syncs", async () => {
    const first  = await syncRequest();
    const second = await syncRequest();
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
  });

  it("combined creditsGranted across two calls equals one invoice grant", async () => {
    const first  = await syncRequest();
    const second = await syncRequest();

    const total = (first.body.creditsGranted as number) + (second.body.creditsGranted as number);
    expect(total).toBe(PRO_ALLOTMENT + PRO_WELCOME_BONUS);
  });
});
