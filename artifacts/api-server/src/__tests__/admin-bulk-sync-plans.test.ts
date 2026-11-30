/**
 * Tests for POST /api/admin/bulk-sync-plans
 *
 * Suite 1 — Per-user error handling
 *   Verifies that when Stripe throws a rate-limit error for one user the loop
 *   continues and that user's result has status "failed" while subsequent users
 *   still complete normally.
 *
 * Suite 2 — Response totals
 *   Verifies that `synced`, `skipped`, and `failed` counts in the final response
 *   match the actual per-user outcomes, even when some users error out mid-batch.
 *
 * All external I/O (Clerk, Stripe, PostgreSQL) is mocked so the tests run
 * without live credentials or network access.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

// ─── Hoisted fixtures and mutable mock state ───────────────────────────────────

const {
  ADMIN_EMAIL,
  ADMIN_CLERK_ID,
  TEST_PRICE_ID,
  EXPECTED_PLAN,
  updateUserSpy,
  upsertSubscriptionSpy,
  grantCreditsSpy,
  state,
} = vi.hoisted(() => {
  /**
   * Mutable state shared across all vi.mock() factory closures.
   * Factories run at hoist time, so every piece that can change per-test
   * must live here (not in a beforeEach-initialised const).
   */
  const state = {
    /** Who is making the current request */
    actingAs: "admin" as "admin" | "none",
    /**
     * The list of user rows returned by db.select().from(users).where(isNotNull(...))
     * Each entry: { id, email, stripeSubscriptionId }
     */
    dbUsers: [] as Array<{
      id: string;
      email: string | null;
      stripeSubscriptionId: string | null;
    }>,
    /**
     * Per-subscription-ID Stripe responses.
     * Map from subId → { status, priceId } | Error
     * An Error value causes stripe.subscriptions.retrieve to throw.
     */
    stripeResponses: new Map<
      string,
      { status: string; priceId: string } | Error
    >(),
  };

  return {
    ADMIN_EMAIL:          "crusius00@gmail.com",
    ADMIN_CLERK_ID:       "user_admin_clerk_01",
    TEST_PRICE_ID:        "price_pro_monthly",
    EXPECTED_PLAN:        "Pro",
    updateUserSpy:        vi.fn().mockResolvedValue({}),
    upsertSubscriptionSpy: vi.fn().mockResolvedValue(undefined),
    grantCreditsSpy:      vi.fn().mockResolvedValue(5),
    state,
  };
});

// ─── Module mocks ──────────────────────────────────────────────────────────────

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => {
    if (state.actingAs === "admin") return { userId: ADMIN_CLERK_ID };
    return { userId: null };
  },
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

vi.mock("@workspace/db", () => {
  const col = (name: string) => ({
    name,
    queryChunks: [],
    mapWith: () => {},
    mapFromDriverValue: (v: unknown) => v,
  });
  return {
    db: {
      execute: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
      // select().from().where() — used by bulk-sync-plans
      select: () => ({
        from: () => ({
          where: () => Promise.resolve(state.dbUsers),
          // For update().set().where() in sync-user-plan's clear-clerkSyncFailedAt step
          set: () => ({ where: () => Promise.resolve() }),
        }),
      }),
      update: () => ({ set: () => ({ where: () => Promise.resolve() }) }),
    },
    pool: { connect: vi.fn() },
    users: {
      id: col("id"),
      email: col("email"),
      stripeSubscriptionId: col("stripe_subscription_id"),
      stripeCustomerId: col("stripe_customer_id"),
      clerkSyncFailedAt: col("clerk_sync_failed_at"),
    },
    referralCommissions: { referredUserId: col("referred_user_id") },
  };
});

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: vi.fn().mockReturnValue({}),
    isNotNull: vi.fn().mockReturnValue({}),
    isNull: vi.fn().mockReturnValue({}),
  };
});

vi.mock("@workspace/db/schema", () => ({ users: {}, referralCommissions: {} }));

vi.mock("../stripe/stripeClient", () => ({
  getStripeSync: vi.fn().mockResolvedValue({
    processWebhook: vi.fn().mockResolvedValue(undefined),
  }),
  getUncachableStripeClient: vi.fn().mockImplementation(async () => ({
    subscriptions: {
      retrieve: vi.fn().mockImplementation(async (subId: string) => {
        const response = state.stripeResponses.get(subId);
        if (!response) {
          throw new Error(`Unexpected subscription retrieve call for ${subId}`);
        }
        if (response instanceof Error) {
          throw response;
        }
        return {
          id: subId,
          status: response.status,
          items: { data: [{ price: { id: response.priceId } }] },
        };
      }),
      list: vi.fn().mockResolvedValue({ data: [] }),
    },
    invoices: {
      list: vi.fn().mockResolvedValue({ data: [], has_more: false }),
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
    upsertUser: vi.fn().mockResolvedValue({ id: "user_x", email: "x@example.com" }),
    getUser: vi.fn().mockResolvedValue(null),
    getSubscription: vi.fn().mockResolvedValue(null),
    upsertSubscription: upsertSubscriptionSpy,
    updateUserStripeInfo: vi.fn().mockResolvedValue(undefined),
    clearUserSubscription: vi.fn().mockResolvedValue(undefined),
    getUserByStripeCustomerId: vi.fn().mockResolvedValue(null),
    listProductsWithPrices: vi.fn().mockResolvedValue([]),
    getProduct: vi.fn().mockResolvedValue(null),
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
  return {
    ...actual,
    recordCommissionForInvoice: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    ensureUserCredits:              vi.fn().mockResolvedValue(undefined),
    initFreeCreditsForNewUser:      vi.fn().mockResolvedValue(undefined),
    isStripeEventProcessed:         vi.fn().mockResolvedValue(false),
    markStripeEventProcessed:       vi.fn().mockResolvedValue(undefined),
    hasReceivedPaidCredits:         vi.fn().mockResolvedValue(false),
    deductGraceDebt:                vi.fn().mockImplementation(async (_uid: string, n: number) => n),
    addCredits:                     vi.fn().mockResolvedValue(undefined),
    deductCredits:                  vi.fn().mockResolvedValue({ ok: true }),
    recordWebhookHeartbeat:         vi.fn().mockResolvedValue(undefined),
    grantSubscriptionCreditAllotment: grantCreditsSpy,
  };
});

// ─── Import app after all mocks are hoisted ───────────────────────────────────

import app from "../app";

// ─── Helpers ───────────────────────────────────────────────────────────────────

function bulkSyncRequest() {
  return request(app)
    .post("/api/admin/bulk-sync-plans")
    .set("Content-Type", "application/json")
    .send({});
}

// ─── Suite 1: Per-user error handling ─────────────────────────────────────────

describe("POST /api/admin/bulk-sync-plans — per-user error handling", () => {
  beforeEach(() => {
    state.actingAs = "admin";
    state.stripeResponses.clear();
    updateUserSpy.mockClear();
    upsertSubscriptionSpy.mockClear();
    grantCreditsSpy.mockClear();
  });

  it("returns 403 when the caller is not an admin", async () => {
    state.actingAs = "none";
    state.dbUsers = [];
    const res = await bulkSyncRequest();
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "Forbidden" });
  });

  it("marks a user as 'failed' when Stripe throws a rate-limit error for that user", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    state.dbUsers = [USER_A];
    state.stripeResponses.set(
      "sub_a",
      Object.assign(new Error("Rate limit exceeded; request was retried 3 times."), {
        type: "StripeRateLimitError",
      }),
    );

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    const result = res.body.results.find((r: any) => r.userId === USER_A.id);
    expect(result).toBeDefined();
    expect(result.status).toBe("failed");
    expect(result.reason).toMatch(/rate limit/i);
  });

  it("continues to the next user after a rate-limit error on the previous user", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    const USER_B = { id: "user_b", email: "b@example.com", stripeSubscriptionId: "sub_b" };
    state.dbUsers = [USER_A, USER_B];

    // User A throws; User B succeeds
    state.stripeResponses.set(
      "sub_a",
      Object.assign(new Error("Rate limit exceeded"), { type: "StripeRateLimitError" }),
    );
    state.stripeResponses.set("sub_b", { status: "active", priceId: TEST_PRICE_ID });

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);

    const resultA = res.body.results.find((r: any) => r.userId === USER_A.id);
    const resultB = res.body.results.find((r: any) => r.userId === USER_B.id);

    expect(resultA.status).toBe("failed");
    expect(resultB.status).toBe("synced");
  });

  it("does NOT call clerkClient.users.updateUser for a user whose Stripe call failed", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    state.dbUsers = [USER_A];
    state.stripeResponses.set(
      "sub_a",
      new Error("Rate limit exceeded"),
    );

    await bulkSyncRequest();

    expect(updateUserSpy).not.toHaveBeenCalledWith(USER_A.id, expect.anything());
  });

  it("still calls clerkClient.users.updateUser for a user that succeeds after a prior failure", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    const USER_B = { id: "user_b", email: "b@example.com", stripeSubscriptionId: "sub_b" };
    state.dbUsers = [USER_A, USER_B];

    state.stripeResponses.set("sub_a", new Error("Rate limit exceeded"));
    state.stripeResponses.set("sub_b", { status: "active", priceId: TEST_PRICE_ID });

    await bulkSyncRequest();

    expect(updateUserSpy).toHaveBeenCalledWith(
      USER_B.id,
      { publicMetadata: { plan: EXPECTED_PLAN } },
    );
  });

  it("marks a user as 'skipped' when their subscription status is not active or trialing", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    state.dbUsers = [USER_A];
    state.stripeResponses.set("sub_a", { status: "canceled", priceId: TEST_PRICE_ID });

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    const result = res.body.results.find((r: any) => r.userId === USER_A.id);
    expect(result.status).toBe("skipped");
    expect(result.reason).toMatch(/canceled/);
  });

  it("marks a user as 'synced' when their subscription is active", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    state.dbUsers = [USER_A];
    state.stripeResponses.set("sub_a", { status: "active", priceId: TEST_PRICE_ID });

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    const result = res.body.results.find((r: any) => r.userId === USER_A.id);
    expect(result.status).toBe("synced");
    expect(result.plan).toBe(EXPECTED_PLAN);
  });

  it("marks a user as 'synced' when their subscription is trialing", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    state.dbUsers = [USER_A];
    state.stripeResponses.set("sub_a", { status: "trialing", priceId: TEST_PRICE_ID });

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    const result = res.body.results.find((r: any) => r.userId === USER_A.id);
    expect(result.status).toBe("synced");
  });

  it("processes all remaining users after multiple consecutive Stripe errors", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    const USER_B = { id: "user_b", email: "b@example.com", stripeSubscriptionId: "sub_b" };
    const USER_C = { id: "user_c", email: "c@example.com", stripeSubscriptionId: "sub_c" };
    state.dbUsers = [USER_A, USER_B, USER_C];

    // First two fail; third succeeds
    state.stripeResponses.set("sub_a", new Error("Rate limit exceeded"));
    state.stripeResponses.set("sub_b", new Error("Service unavailable"));
    state.stripeResponses.set("sub_c", { status: "active", priceId: TEST_PRICE_ID });

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);

    const resultA = res.body.results.find((r: any) => r.userId === USER_A.id);
    const resultB = res.body.results.find((r: any) => r.userId === USER_B.id);
    const resultC = res.body.results.find((r: any) => r.userId === USER_C.id);

    expect(resultA.status).toBe("failed");
    expect(resultB.status).toBe("failed");
    expect(resultC.status).toBe("synced");
  });
});

// ─── Suite 2: Response totals ─────────────────────────────────────────────────

describe("POST /api/admin/bulk-sync-plans — response totals", () => {
  beforeEach(() => {
    state.actingAs = "admin";
    state.stripeResponses.clear();
    updateUserSpy.mockClear();
    upsertSubscriptionSpy.mockClear();
    grantCreditsSpy.mockClear();
  });

  it("returns correct totals when all users succeed", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    const USER_B = { id: "user_b", email: "b@example.com", stripeSubscriptionId: "sub_b" };
    state.dbUsers = [USER_A, USER_B];
    state.stripeResponses.set("sub_a", { status: "active", priceId: TEST_PRICE_ID });
    state.stripeResponses.set("sub_b", { status: "active", priceId: TEST_PRICE_ID });

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      processed: 2,
      synced:    2,
      skipped:   0,
      failed:    0,
    });
    expect(res.body.results).toHaveLength(2);
  });

  it("returns correct totals when one user fails and one succeeds", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    const USER_B = { id: "user_b", email: "b@example.com", stripeSubscriptionId: "sub_b" };
    state.dbUsers = [USER_A, USER_B];
    state.stripeResponses.set("sub_a", new Error("Rate limit exceeded"));
    state.stripeResponses.set("sub_b", { status: "active", priceId: TEST_PRICE_ID });

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      processed: 2,
      synced:    1,
      skipped:   0,
      failed:    1,
    });
    expect(res.body.results).toHaveLength(2);
  });

  it("returns correct totals across all three outcome categories", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    const USER_B = { id: "user_b", email: "b@example.com", stripeSubscriptionId: "sub_b" };
    const USER_C = { id: "user_c", email: "c@example.com", stripeSubscriptionId: "sub_c" };
    state.dbUsers = [USER_A, USER_B, USER_C];

    state.stripeResponses.set("sub_a", { status: "active",   priceId: TEST_PRICE_ID }); // synced
    state.stripeResponses.set("sub_b", { status: "canceled", priceId: TEST_PRICE_ID }); // skipped
    state.stripeResponses.set("sub_c", new Error("Rate limit exceeded"));               // failed

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      processed: 3,
      synced:    1,
      skipped:   1,
      failed:    1,
    });
    expect(res.body.results).toHaveLength(3);
  });

  it("returns correct totals when all users are skipped due to inactive subscriptions", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    const USER_B = { id: "user_b", email: "b@example.com", stripeSubscriptionId: "sub_b" };
    state.dbUsers = [USER_A, USER_B];
    state.stripeResponses.set("sub_a", { status: "canceled", priceId: TEST_PRICE_ID });
    state.stripeResponses.set("sub_b", { status: "past_due", priceId: TEST_PRICE_ID });

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      processed: 2,
      synced:    0,
      skipped:   2,
      failed:    0,
    });
  });

  it("returns correct totals when all users fail due to Stripe errors", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    const USER_B = { id: "user_b", email: "b@example.com", stripeSubscriptionId: "sub_b" };
    const USER_C = { id: "user_c", email: "c@example.com", stripeSubscriptionId: "sub_c" };
    state.dbUsers = [USER_A, USER_B, USER_C];
    state.stripeResponses.set("sub_a", new Error("Rate limit exceeded"));
    state.stripeResponses.set("sub_b", new Error("Rate limit exceeded"));
    state.stripeResponses.set("sub_c", new Error("Rate limit exceeded"));

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      processed: 3,
      synced:    0,
      skipped:   0,
      failed:    3,
    });
  });

  it("returns processed count equal to the total number of users with a subscription ID", async () => {
    const users = [
      { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" },
      { id: "user_b", email: "b@example.com", stripeSubscriptionId: "sub_b" },
      { id: "user_c", email: "c@example.com", stripeSubscriptionId: "sub_c" },
      { id: "user_d", email: "d@example.com", stripeSubscriptionId: "sub_d" },
    ];
    state.dbUsers = users;
    users.forEach((u) =>
      state.stripeResponses.set(u.stripeSubscriptionId!, {
        status: "active",
        priceId: TEST_PRICE_ID,
      }),
    );

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    expect(res.body.processed).toBe(4);
    expect(res.body.synced + res.body.skipped + res.body.failed).toBe(4);
    expect(res.body.results).toHaveLength(4);
  });

  it("returns zero totals and an empty results array when no users have a subscription ID", async () => {
    state.dbUsers = [];

    const res = await bulkSyncRequest();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      processed: 0,
      synced:    0,
      skipped:   0,
      failed:    0,
    });
    expect(res.body.results).toEqual([]);
  });

  it("includes the failed user's reason string in the results array", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    state.dbUsers = [USER_A];
    state.stripeResponses.set("sub_a", new Error("Rate limit exceeded"));

    const res = await bulkSyncRequest();

    const result = res.body.results[0];
    expect(result.status).toBe("failed");
    expect(typeof result.reason).toBe("string");
    expect(result.reason.length).toBeGreaterThan(0);
  });

  it("includes subscriptionId in every result entry regardless of outcome", async () => {
    const USER_A = { id: "user_a", email: "a@example.com", stripeSubscriptionId: "sub_a" };
    const USER_B = { id: "user_b", email: "b@example.com", stripeSubscriptionId: "sub_b" };
    const USER_C = { id: "user_c", email: "c@example.com", stripeSubscriptionId: "sub_c" };
    state.dbUsers = [USER_A, USER_B, USER_C];

    state.stripeResponses.set("sub_a", { status: "active",   priceId: TEST_PRICE_ID });
    state.stripeResponses.set("sub_b", { status: "canceled", priceId: TEST_PRICE_ID });
    state.stripeResponses.set("sub_c", new Error("Rate limit exceeded"));

    const res = await bulkSyncRequest();

    for (const result of res.body.results) {
      expect(typeof result.subscriptionId).toBe("string");
      expect(result.subscriptionId.length).toBeGreaterThan(0);
    }
  });
});
