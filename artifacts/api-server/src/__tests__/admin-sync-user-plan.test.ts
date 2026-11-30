/**
 * Tests for POST /api/admin/sync-user-plan (endpoint correctness) and the
 * resulting GET /auth/me plan visibility (end-to-end flow).
 *
 * Suite 1 — POST /api/admin/sync-user-plan
 *   Verifies auth guard, input validation, subscription guards, happy-path
 *   response shape, and that clerkClient.users.updateUser is called with the
 *   derived plan.
 *
 * Suite 2 — Plan visibility on GET /auth/me after a sync
 *   Verifies that after syncClerkPlanStrict patches publicMetadata.plan, the
 *   NEXT /auth/me response carries the correct plan — even when the local
 *   database subscription row is missing (webhook-gap scenario) or the
 *   subscription is trialing.
 *
 * Plan-visibility note (see docs/plan-sync-visibility.md):
 *   /auth/me resolves plans with this priority:
 *     1. getPlanName() (DB/Stripe) — only overrides when it confirms a PAID tier
 *     2. Clerk publicMetadata.plan — used when getPlanName() returns "Free"
 *     3. "free" — final fallback
 *   This means admin plan syncs via syncClerkPlanStrict are immediately visible
 *   on the next page load, even if the local DB subscription row is absent.
 *
 * All external I/O (Clerk, Stripe, PostgreSQL) is mocked so the tests run
 * without live credentials or network access.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

// ─── Hoisted fixtures and mutable mock state ───────────────────────────────────
// All constants and mutable variables that are referenced inside vi.mock()
// factories MUST be created with vi.hoisted() — mock factories are hoisted
// before module-level const declarations are initialised.

const {
  ADMIN_EMAIL,
  ADMIN_CLERK_ID,
  STUDENT_CLERK_ID,
  STUDENT_EMAIL,
  STUDENT_NAME,
  TEST_USER_ID,
  TEST_EMAIL,
  TEST_SUB_ID,
  TEST_PRICE_ID,
  TEST_CUSTOMER_ID,
  EXPECTED_PLAN,
  updateUserSpy,
  updateUserStripeInfoSpy,
  state,
} = vi.hoisted(() => {
  const state = {
    /** Who is making the current request */
    actingAs: "admin" as "admin" | "student" | "none",
    /** publicMetadata.plan Clerk returns for the STUDENT user */
    studentClerkPlan: "free" as string,
    /** Whether storage.getUser / getSubscription simulate an active local sub */
    storageHasActiveSub: false as boolean,
    /** Row returned by db.select().from(users).where().limit() — null = 404 */
    dbUserRow: null as Record<string, unknown> | null,
    /** Stripe subscription status */
    stripeSubStatus: "active" as string,
    /** Stripe price ID on the subscription */
    stripeSubPriceId: "price_pro_monthly" as string,
    /** Data returned by stripe.subscriptions.list() for the fallback path */
    stripeListData: [] as Array<Record<string, unknown>>,
    /** User returned by storage.getUserByStripeCustomerId — null = not found */
    customerUser: null as Record<string, unknown> | null,
    /** State written by the authoritative local billing repair */
    storagePointerId: null as string | null,
    storageCustomerId: null as string | null,
    storageMirror: null as Record<string, unknown> | null,
    failLocalMirror: false as boolean,
  };

  return {
    ADMIN_EMAIL:      "crusius00@gmail.com",
    ADMIN_CLERK_ID:   "user_admin_clerk_01",
    STUDENT_CLERK_ID: "user_student_clerk_01",
    STUDENT_EMAIL:    "student@example.com",
    STUDENT_NAME:     "Test Student",
    TEST_USER_ID:     "user_test_01",
    TEST_EMAIL:       "student@example.com",
    TEST_SUB_ID:      "sub_test_01",
    TEST_PRICE_ID:    "price_pro_monthly",
    TEST_CUSTOMER_ID: "cus_test_01",
    EXPECTED_PLAN:    "Pro",
    updateUserSpy:            vi.fn().mockResolvedValue({}),
    updateUserStripeInfoSpy:  vi.fn().mockImplementation(async (
      _userId: string,
      info: { stripeCustomerId?: string; stripeSubscriptionId?: string },
    ) => {
      state.storageCustomerId = info.stripeCustomerId ?? state.storageCustomerId;
      state.storagePointerId = info.stripeSubscriptionId ?? state.storagePointerId;
    }),
    state,
  };
});

// ─── Module mocks ──────────────────────────────────────────────────────────────

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => {
    if (state.actingAs === "admin")   return { userId: ADMIN_CLERK_ID };
    if (state.actingAs === "student") return { userId: STUDENT_CLERK_ID };
    return { userId: null };
  },
  clerkClient: {
    users: {
      /**
       * Called by:
       *   - isAdmin()  → expects ADMIN_CLERK_ID → returns admin email
       *   - /auth/me   → expects STUDENT_CLERK_ID → returns student profile
       */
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
        if (userId === STUDENT_CLERK_ID) {
          return {
            id: STUDENT_CLERK_ID,
            emailAddresses: [{ emailAddress: STUDENT_EMAIL }],
            primaryEmailAddress: { emailAddress: STUDENT_EMAIL },
            firstName: STUDENT_NAME,
            lastName: null,
            username: null,
            imageUrl: null,
            publicMetadata: { plan: state.studentClerkPlan },
          };
        }
        return { emailAddresses: [], publicMetadata: {} };
      }),
      // Called by syncClerkPlanStrict() — the key assertion in Suite 1.
      updateUser: updateUserSpy,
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
      stripeCustomerId: col("stripe_customer_id"),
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
      list: vi.fn().mockImplementation(async () => ({
        data: state.stripeListData,
      })),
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

// Hoisted spy for storage.upsertSubscription — checked in Suite 1 to confirm
// the DB repair step runs after a successful sync.
const { upsertSubscriptionSpy } = vi.hoisted(() => ({
  upsertSubscriptionSpy: vi.fn().mockImplementation(async (
    subscriptionId: string,
    stripePayload: Record<string, unknown>,
    planName: string,
  ) => {
    if (state.failLocalMirror) {
      throw new Error("simulated local mirror failure");
    }
    state.storageMirror = {
      id: subscriptionId,
      customer: stripePayload.customer ?? TEST_CUSTOMER_ID,
      status: stripePayload.status,
      metadata: {
        ...((stripePayload.metadata as Record<string, unknown>) ?? {}),
        planName,
      },
    };
  }),
}));

/**
 * Storage mock for auth.ts and tierLimits.ts.
 * - upsertUser: called on every /auth/me
 * - getUser / getSubscription: called by getPlanName()
 * - upsertSubscription: called by the admin sync endpoint to repair the DB row
 * state.storageHasActiveSub controls whether getPlanName finds an active sub.
 */
vi.mock("../stripe/storage", () => ({
  storage: {
    upsertUser: vi.fn().mockImplementation(async () => ({
      id: STUDENT_CLERK_ID,
      email: STUDENT_EMAIL,
    })),
    getUser: vi.fn().mockImplementation(async () => ({
      id: STUDENT_CLERK_ID,
      email: STUDENT_EMAIL,
      stripeCustomerId: state.storageCustomerId ?? (state.storageHasActiveSub ? "cus_test" : null),
      stripeSubscriptionId: state.storagePointerId ?? (state.storageHasActiveSub ? TEST_SUB_ID : null),
    })),
    getSubscription: vi.fn().mockImplementation(async () =>
      state.storageMirror
        ?? (state.storageHasActiveSub
          ? { id: TEST_SUB_ID, status: "active", metadata: { planName: "Pro" }, customer: "cus_test" }
          : null),
    ),
    upsertSubscription: upsertSubscriptionSpy,
    updateUserStripeInfo: updateUserStripeInfoSpy,
    clearUserSubscription: vi.fn().mockResolvedValue(undefined),
    getUserByStripeCustomerId: vi.fn().mockImplementation(async () => state.customerUser),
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
  return { ...actual, recordCommissionForInvoice: vi.fn().mockResolvedValue(undefined) };
});

vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    ensureUserCredits:         vi.fn().mockResolvedValue(undefined),
    initFreeCreditsForNewUser: vi.fn().mockResolvedValue(undefined),
    isStripeEventProcessed:    vi.fn().mockResolvedValue(false),
    markStripeEventProcessed:  vi.fn().mockResolvedValue(undefined),
    hasReceivedPaidCredits:    vi.fn().mockResolvedValue(false),
    deductGraceDebt:           vi.fn().mockImplementation(async (_uid: string, n: number) => n),
    addCredits:                vi.fn().mockResolvedValue(undefined),
    deductCredits:             vi.fn().mockResolvedValue({ ok: true }),
    recordWebhookHeartbeat:    vi.fn().mockResolvedValue(undefined),
  };
});

// ─── Import app and WebhookHandlers after all mocks are hoisted ───────────────

import app from "../app";
import { WebhookHandlers } from "../stripe/webhookHandlers";

// ─── Helpers ───────────────────────────────────────────────────────────────────

function syncRequest(body: Record<string, unknown> = { email: TEST_EMAIL }) {
  return request(app)
    .post("/api/admin/sync-user-plan")
    .set("Content-Type", "application/json")
    .send(body);
}

function meRequest() {
  return request(app).get("/api/auth/me");
}

// ─── Suite 1: POST /api/admin/sync-user-plan ──────────────────────────────────

describe("POST /api/admin/sync-user-plan", () => {
  beforeEach(() => {
    state.actingAs        = "admin";
    state.stripeSubStatus  = "active";
    state.stripeSubPriceId = TEST_PRICE_ID;
    state.stripeListData   = [];
    state.dbUserRow = {
      id: TEST_USER_ID,
      email: TEST_EMAIL,
      stripeSubscriptionId: TEST_SUB_ID,
      stripeCustomerId:     TEST_CUSTOMER_ID,
    };
    updateUserSpy.mockClear();
    updateUserStripeInfoSpy.mockClear();
    upsertSubscriptionSpy.mockClear();
    state.storagePointerId = null;
    state.storageCustomerId = null;
    state.storageMirror = null;
    state.failLocalMirror = false;
  });

  // ── Auth guard ──────────────────────────────────────────────────────────────

  it("returns 403 when the caller is not an admin", async () => {
    state.actingAs = "none";
    const res = await syncRequest();
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "Forbidden" });
  });

  // ── Input validation ────────────────────────────────────────────────────────

  it("returns 400 when email is missing from the request body", async () => {
    const res = await syncRequest({});
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "email is required" });
  });

  it("returns 400 when email is not a string", async () => {
    const res = await syncRequest({ email: 42 });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "email is required" });
  });

  // ── User lookup ─────────────────────────────────────────────────────────────

  it("returns 404 when no user exists with the given email", async () => {
    state.dbUserRow = null;
    const res = await syncRequest({ email: "nobody@example.com" });
    expect(res.status).toBe(404);
  });

  // ── Subscription guard ──────────────────────────────────────────────────────

  it("returns 422 when the user has neither a subscription ID nor a customer ID", async () => {
    state.dbUserRow = { id: TEST_USER_ID, email: TEST_EMAIL, stripeSubscriptionId: null, stripeCustomerId: null };
    const res = await syncRequest();
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("neither");
  });

  it("returns 422 when the customer lookup finds no active or trialing subscription", async () => {
    state.dbUserRow = { id: TEST_USER_ID, email: TEST_EMAIL, stripeSubscriptionId: null, stripeCustomerId: TEST_CUSTOMER_ID };
    state.stripeListData = []; // Stripe returns no entitled subs
    const res = await syncRequest();
    expect(res.status).toBe(422);
    expect(res.body.error).toContain(`No active or trialing Stripe subscription found for customer ${TEST_CUSTOMER_ID}`);
  });

  // ── Fallback path: NULL subscriptionId + valid customerId ───────────────────

  it("recovers via customer lookup when subscriptionId is NULL but customerId is set", async () => {
    const RECOVERED_SUB_ID = "sub_recovered_01";
    state.dbUserRow = {
      id: TEST_USER_ID,
      email: TEST_EMAIL,
      stripeSubscriptionId: null,
      stripeCustomerId: TEST_CUSTOMER_ID,
    };
    state.stripeListData = [{
      id: RECOVERED_SUB_ID,
      status: "active",
      items: { data: [{ price: { id: TEST_PRICE_ID } }] },
    }];

    const res = await syncRequest();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      userId:         TEST_USER_ID,
      email:          TEST_EMAIL,
      plan:           EXPECTED_PLAN,
      subscriptionId: RECOVERED_SUB_ID,
      recovered:      true,
    });
  });

  it("backfills the subscription ID into the DB row when recovered via customer lookup", async () => {
    const RECOVERED_SUB_ID = "sub_recovered_01";
    state.dbUserRow = {
      id: TEST_USER_ID,
      email: TEST_EMAIL,
      stripeSubscriptionId: null,
      stripeCustomerId: TEST_CUSTOMER_ID,
    };
    state.stripeListData = [{
      id: RECOVERED_SUB_ID,
      status: "active",
      items: { data: [{ price: { id: TEST_PRICE_ID } }] },
    }];

    await syncRequest();

    expect(updateUserStripeInfoSpy).toHaveBeenCalledWith(
      TEST_USER_ID,
      {
        stripeCustomerId: TEST_CUSTOMER_ID,
        stripeSubscriptionId: RECOVERED_SUB_ID,
      },
    );
  });

  it("still calls clerkClient.users.updateUser with the plan when recovering via customer lookup", async () => {
    const RECOVERED_SUB_ID = "sub_recovered_02";
    state.dbUserRow = {
      id: TEST_USER_ID,
      email: TEST_EMAIL,
      stripeSubscriptionId: null,
      stripeCustomerId: TEST_CUSTOMER_ID,
    };
    state.stripeListData = [{
      id: RECOVERED_SUB_ID,
      status: "active",
      items: { data: [{ price: { id: TEST_PRICE_ID } }] },
    }];

    await syncRequest();

    expect(updateUserSpy).toHaveBeenCalledWith(
      TEST_USER_ID,
      { publicMetadata: { plan: EXPECTED_PLAN } },
    );
  });

  it("recovers via customer lookup when the found subscription is trialing", async () => {
    // Trialing subscriptions are excluded from Stripe's status:"active" filter.
    // The fallback must query without a status filter and find trialing subs locally.
    const RECOVERED_SUB_ID = "sub_recovered_trialing_01";
    state.dbUserRow = {
      id: TEST_USER_ID,
      email: TEST_EMAIL,
      stripeSubscriptionId: null,
      stripeCustomerId: TEST_CUSTOMER_ID,
    };
    state.stripeListData = [{
      id:     RECOVERED_SUB_ID,
      status: "trialing",
      items:  { data: [{ price: { id: TEST_PRICE_ID } }] },
    }];

    const res = await syncRequest();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      userId:         TEST_USER_ID,
      plan:           EXPECTED_PLAN,
      subscriptionId: RECOVERED_SUB_ID,
      recovered:      true,
    });
    // Clerk must be updated with the derived plan.
    expect(updateUserSpy).toHaveBeenCalledWith(
      TEST_USER_ID,
      { publicMetadata: { plan: EXPECTED_PLAN } },
    );
  });

  it("returns 422 when the Stripe subscription is canceled", async () => {
    state.stripeSubStatus = "canceled";
    const res = await syncRequest();
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("canceled");
  });

  it("returns 422 when the Stripe subscription is past_due", async () => {
    state.stripeSubStatus = "past_due";
    const res = await syncRequest();
    expect(res.status).toBe(422);
  });

  it("returns 422 when the price ID cannot be mapped to a known plan", async () => {
    state.stripeSubPriceId = "price_unknown_xyz";
    const res = await syncRequest();
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("Could not derive a plan name");
  });

  // ── Happy path ──────────────────────────────────────────────────────────────

  it("returns 200 with the derived plan name on a successful sync", async () => {
    const res = await syncRequest();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      userId:         TEST_USER_ID,
      email:          TEST_EMAIL,
      plan:           EXPECTED_PLAN,
      subscriptionId: TEST_SUB_ID,
    });
  });

  it("returns a non-success response when the required local mirror repair fails", async () => {
    state.failLocalMirror = true;

    const res = await syncRequest();

    expect(res.status).toBe(502);
    expect(res.body.error).toContain("local Stripe billing records could not be repaired");
    expect(updateUserSpy).not.toHaveBeenCalled();
  });

  it("can retry a failed local repair without leaving a false success", async () => {
    state.failLocalMirror = true;
    const failed = await syncRequest();
    expect(failed.status).toBe(502);

    state.failLocalMirror = false;
    const retried = await syncRequest();

    expect(retried.status).toBe(200);
    expect(retried.body).toMatchObject({
      plan: EXPECTED_PLAN,
      subscriptionId: TEST_SUB_ID,
      localMirrorVerified: true,
    });
  });

  it("makes a successful sync visible to /auth/me from the repaired local subscription", async () => {
    const sync = await syncRequest();
    expect(sync.status).toBe(200);

    state.actingAs = "student";
    const me = await meRequest();

    expect(me.status).toBe(200);
    expect(me.body.plan).toBe("pro");
  });

  it("accepts an active subscription", async () => {
    state.stripeSubStatus = "active";
    const res = await syncRequest();
    expect(res.status).toBe(200);
    expect(res.body.plan).toBe(EXPECTED_PLAN);
  });

  it("accepts a trialing subscription", async () => {
    state.stripeSubStatus = "trialing";
    const res = await syncRequest();
    expect(res.status).toBe(200);
    expect(res.body.plan).toBe(EXPECTED_PLAN);
  });

  // ── Clerk metadata update ───────────────────────────────────────────────────

  it("calls clerkClient.users.updateUser with the correct plan in publicMetadata", async () => {
    await syncRequest();
    expect(updateUserSpy).toHaveBeenCalledWith(
      TEST_USER_ID,
      { publicMetadata: { plan: EXPECTED_PLAN } },
    );
  });

  it("calls clerkClient.users.updateUser exactly once per request", async () => {
    await syncRequest();
    expect(updateUserSpy).toHaveBeenCalledTimes(1);
  });

  it("does NOT call clerkClient.users.updateUser when the subscription is inactive", async () => {
    state.stripeSubStatus = "canceled";
    await syncRequest();
    expect(updateUserSpy).not.toHaveBeenCalled();
  });

  // ── DB subscription row repair ───────────────────────────────────────────────
  //
  // The sync endpoint must also upsert the local stripe.subscriptions row so
  // that getPlanName() — used by AI feature gates — returns the correct tier
  // directly, not only via the Clerk-metadata fallback in /auth/me.

  it("calls storage.upsertSubscription with (subscriptionId, stripePayload, planName) on success", async () => {
    await syncRequest();
    // Signature: (subscriptionId, stripePayload, planName)
    // stripePayload is the raw Stripe subscription object so upsertSubscription
    // can write _raw_data and let generated columns (status/customer/metadata) derive.
    expect(upsertSubscriptionSpy).toHaveBeenCalledWith(
      TEST_SUB_ID,
      expect.any(Object), // raw Stripe subscription payload
      EXPECTED_PLAN,      // planName as the 3rd argument
    );
  });

  it("calls storage.upsertSubscription exactly once per request", async () => {
    await syncRequest();
    expect(upsertSubscriptionSpy).toHaveBeenCalledTimes(1);
  });

  it("does NOT call storage.upsertSubscription when the subscription is inactive", async () => {
    state.stripeSubStatus = "canceled";
    await syncRequest();
    expect(upsertSubscriptionSpy).not.toHaveBeenCalled();
  });
});

// ─── Suite 2: Plan visibility on GET /auth/me after a sync ───────────────────
//
// These tests confirm the end-to-end requirement: after syncClerkPlanStrict
// patches publicMetadata.plan, the user MUST see the correct plan on the next
// GET /auth/me request.
//
// Critical scenario — webhook gap:
//   - DB has no active subscription row (getPlanName returns "Free").
//   - Admin called POST /admin/sync-user-plan → Clerk publicMetadata.plan = "pro".
//   - User reloads → /auth/me must return "pro", not "free".
//
// The fix in auth.ts: only let getPlanName override the plan when it returns a
// PAID tier. When it returns "Free", preserve the Clerk metadata value.

describe("GET /auth/me — plan visibility after admin sync", () => {
  beforeEach(() => {
    state.actingAs            = "student";
    state.storageHasActiveSub = false; // simulates webhook-gap: no DB sub row
    state.storagePointerId    = null;
    state.storageCustomerId   = null;
    state.storageMirror       = null;
    state.failLocalMirror     = false;
  });

  // ── Webhook-gap: DB sub row missing, Clerk metadata set by admin sync ────────
  //
  // syncClerkPlanStrict writes CAPITALIZED plan names to Clerk publicMetadata
  // ("Pro", "Pro Plus", "Max") because it derives them from EXPECTED_PLAN which
  // comes from getPlanNameFromPriceId. /auth/me must:
  //   a) normalize capitalized names to lowercase API codes ("Pro" → "pro")
  //   b) preserve the Clerk value when getPlanName() returns "Free" (no sub row)
  // Together these ensure the admin sync is immediately visible on next load.

  it("returns 'pro' when Clerk metadata is 'Pro' and the DB sub row is missing", async () => {
    // syncClerkPlanStrict writes "Pro" (capitalized) to Clerk.
    // getPlanName() returns "Free" — no sub row.
    // /auth/me must normalize "Pro" → "pro" and preserve it.
    state.studentClerkPlan    = "Pro"; // value syncClerkPlanStrict actually writes
    state.storageHasActiveSub = false;

    const res = await meRequest();
    expect(res.status).toBe(200);
    expect(res.body.plan).toBe("pro");
  });

  it("returns 'pro_plus' when Clerk metadata is 'Pro Plus' and the DB sub row is missing", async () => {
    state.studentClerkPlan    = "Pro Plus"; // capitalized, as written by sync
    state.storageHasActiveSub = false;

    const res = await meRequest();
    expect(res.status).toBe(200);
    expect(res.body.plan).toBe("pro_plus");
  });

  it("returns 'max' when Clerk metadata is 'Max' and the DB sub row is missing", async () => {
    state.studentClerkPlan    = "Max"; // capitalized, as written by sync
    state.storageHasActiveSub = false;

    const res = await meRequest();
    expect(res.status).toBe(200);
    expect(res.body.plan).toBe("max");
  });

  // ── Happy path: active DB sub row present ────────────────────────────────────

  it("returns the Stripe-derived plan when an active DB subscription exists", async () => {
    // DB sub row present → getPlanName returns "Pro" → /auth/me returns "pro".
    // (This is the normal post-webhook path; admin sync is not needed here.)
    state.studentClerkPlan    = "Pro"; // Clerk consistent with DB
    state.storageHasActiveSub = true;

    const res = await meRequest();
    expect(res.status).toBe(200);
    expect(res.body.plan).toBe("pro");
  });

  // ── Baseline: free user ──────────────────────────────────────────────────────

  it("returns free when neither Clerk metadata nor the DB indicate a paid plan", async () => {
    state.studentClerkPlan    = "free"; // no admin sync; genuine free user
    state.storageHasActiveSub = false;

    const res = await meRequest();
    expect(res.status).toBe(200);
    expect(res.body.plan).toBe("free");
  });

  // ── DB-derived plan overrides stale Clerk metadata ───────────────────────────

  it("returns the DB-derived paid plan even when Clerk metadata is stale-free", async () => {
    // DB confirms "Pro" → overrides stale "free" Clerk metadata.
    state.studentClerkPlan    = "free"; // stale or not-yet-set Clerk metadata
    state.storageHasActiveSub = true;   // DB says "Pro"

    const res = await meRequest();
    expect(res.status).toBe(200);
    expect(res.body.plan).toBe("pro");
  });

  // ── Response shape ───────────────────────────────────────────────────────────

  it("includes correct email alongside the normalized plan code", async () => {
    state.studentClerkPlan    = "Pro"; // capitalized, as written by sync
    state.storageHasActiveSub = false;

    const res = await meRequest();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: STUDENT_EMAIL, plan: "pro" });
  });
});

// ─── Suite 3: handleSubscriptionDeleted — Clerk plan reset on churn ───────────
//
// When a customer's subscription is deleted (customer.subscription.deleted
// webhook), the handler MUST:
//   1. Clear the local DB subscription row via storage.clearUserSubscription
//   2. Reset Clerk publicMetadata.plan to "free" via syncClerkPlan
//
// After that reset, GET /auth/me must return "free" — no stale "Pro" metadata
// surfaced to the churned user.

describe("WebhookHandlers.handleSubscriptionDeleted — Clerk plan reset on churn", () => {
  let clearSubscriptionSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    // Provide a real user so getUserByStripeCustomerId resolves to them.
    state.customerUser = { id: TEST_USER_ID, email: TEST_EMAIL };
    updateUserSpy.mockClear();

    // Grab the mocked storage so we can inspect clearUserSubscription calls.
    const { storage } = await import("../stripe/storage");
    clearSubscriptionSpy = vi.mocked(storage.clearUserSubscription);
    clearSubscriptionSpy.mockClear();
  });

  // ── Core invariant: Clerk metadata is reset to "free" ───────────────────────

  it("calls clerkClient.users.updateUser with plan:'free' for the matched user", async () => {
    await WebhookHandlers.handleSubscriptionDeleted("evt_del_001", TEST_CUSTOMER_ID);

    expect(updateUserSpy).toHaveBeenCalledWith(
      TEST_USER_ID,
      { publicMetadata: { plan: "free" } },
    );
  });

  it("calls clerkClient.users.updateUser exactly once per deletion event", async () => {
    await WebhookHandlers.handleSubscriptionDeleted("evt_del_002", TEST_CUSTOMER_ID);

    expect(updateUserSpy).toHaveBeenCalledTimes(1);
  });

  // ── DB subscription is cleared before the Clerk reset ───────────────────────

  it("clears the DB subscription row for the matched user", async () => {
    await WebhookHandlers.handleSubscriptionDeleted("evt_del_003", TEST_CUSTOMER_ID);

    expect(clearSubscriptionSpy).toHaveBeenCalledWith(TEST_USER_ID);
  });

  // ── No matching user → no Clerk update ──────────────────────────────────────

  it("does NOT call clerkClient.users.updateUser when no user matches the customer ID", async () => {
    state.customerUser = null; // simulate unknown customer

    await WebhookHandlers.handleSubscriptionDeleted("evt_del_004", "cus_unknown");

    expect(updateUserSpy).not.toHaveBeenCalled();
  });

  // ── Plan visibility: GET /auth/me returns "free" after churn ─────────────────
  //
  // After handleSubscriptionDeleted runs:
  //   - DB sub row is gone  (storageHasActiveSub = false)
  //   - Clerk metadata is "free" (reset by syncClerkPlan)
  // /auth/me must surface "free", not a stale paid plan.

  it("GET /auth/me returns 'free' after subscription.deleted fires with no active DB row", async () => {
    // Simulate the post-deletion state:
    //   - Clerk metadata has been reset to "free" by handleSubscriptionDeleted
    //   - DB has no active subscription row
    state.actingAs            = "student";
    state.storageHasActiveSub = false;
    state.studentClerkPlan    = "free";

    const res = await meRequest();
    expect(res.status).toBe(200);
    expect(res.body.plan).toBe("free");
  });

  it("GET /auth/me returns 'free' even when Clerk metadata was previously 'Pro'", async () => {
    // Before deletion: user had stale "Pro" in Clerk (e.g. from a prior paid period).
    // After handleSubscriptionDeleted resets it to "free", /auth/me must not
    // surface the old value.
    state.actingAs            = "student";
    state.storageHasActiveSub = false;
    state.studentClerkPlan    = "free"; // reset value written by handleSubscriptionDeleted

    const res = await meRequest();
    expect(res.status).toBe(200);
    expect(res.body.plan).toBe("free");
  });
});
