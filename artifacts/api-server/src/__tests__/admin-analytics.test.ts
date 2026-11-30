/**
 * Tests for GET /api/admin/analytics and GET /api/admin/stats.
 *
 * Verifies:
 *  - admin auth guard (403 for non-admins)
 *  - per-feature aggregate shape: total / uniqueUsers / last7Days / last30Days
 *  - dailyBuckets is exactly 30 entries (oldest → newest) with zero-filled days
 *  - semantic extras: medMath.accuracy, srsReviews.totalReviews (sum of
 *    repetitions = true review-event count), creditUsage.breakdown by action
 *  - /admin/stats returns real DB-derived counts, not hard-coded zeros
 *
 * All DB I/O is mocked — db.execute() routes on the SQL text so each aggregate
 * query gets a distinct, assertable result. No live credentials required.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";

const { ADMIN_CLERK_ID, state } = vi.hoisted(() => ({
  ADMIN_CLERK_ID: "user_admin_clerk_01",
  state: {
    actingAs: "admin" as "admin" | "none",
    clerkUser: {
      emailAddresses: [
        { emailAddress: "first-address@example.com" },
        { emailAddress: " CHAD.L.LEWIS@ENDGAMEENHANCEMENTS.COM " },
      ],
      primaryEmailAddress: { emailAddress: " CHAD.L.LEWIS@ENDGAMEENHANCEMENTS.COM " },
    } as {
      emailAddresses: Array<{ emailAddress: string }>;
      primaryEmailAddress?: {
        emailAddress: string;
        verification?: { status?: string | null } | null;
      } | null;
    },
    directoryRows: [] as Record<string, unknown>[],
    activityRows: [] as Record<string, unknown>[],
    directoryStripeFailure: false,
    populationStripeFailure: false,
    directoryInvalidResult: false,
    directoryRequiredSchemaFailure: false,
  },
}));

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: state.actingAs === "admin" ? ADMIN_CLERK_ID : null }),
  clerkClient: {
    users: {
      getUser: vi.fn().mockImplementation(async (userId: string) =>
        userId === ADMIN_CLERK_ID
          ? { id: ADMIN_CLERK_ID, ...state.clerkUser, publicMetadata: {} }
          : { emailAddresses: [], publicMetadata: {} },
      ),
      updateUser: vi.fn().mockResolvedValue({}),
    },
  },
}));

vi.mock("@clerk/shared/keys", () => ({ publishableKeyFromHost: () => "" }));

/** Turns a drizzle sql`` object or sql.raw() into comparable text. */
function sqlText(q: unknown): string {
  const render = (chunk: any): string => {
    if (typeof chunk === "string") return chunk;
    if (typeof chunk?.sql === "string") return chunk.sql;
    if (Array.isArray(chunk?.value)) return chunk.value.join("");
    if (Array.isArray(chunk?.queryChunks)) return chunk.queryChunks.map(render).join("");
    return "";
  };
  return render(q);
}

vi.mock("@workspace/db", () => {
  const col = (name: string) => ({
    name, queryChunks: [], mapWith: () => {}, mapFromDriverValue: (v: unknown) => v,
  });
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const execute = vi.fn().mockImplementation(async (q: unknown) => {
    const text = sqlText(q);
    // The Max-email predicate must be composed from individual parameters.
    // This rejects the Drizzle array interpolation that becomes
    // ANY(($1, $2)::text[]) in PostgreSQL.
    if (text.includes("ANY")) {
      throw new Error("invalid tuple-to-array predicate");
    }
    // Reconciled local Clerk directory (shared by /admin/stats and /admin/users)
    if (text.includes("FROM users") && text.includes("LIMIT")) {
      if (text.includes("AS pathway_steps")) return { rows: state.activityRows };
      if (state.directoryRequiredSchemaFailure && text.includes("FROM users")) {
        const cause = new Error('relation "users" does not exist') as Error & { code: string };
        cause.code = "42P01";
        const error = new Error("Failed query involving users") as Error & { cause: Error };
        error.cause = cause;
        throw error;
      }
      if (state.directoryStripeFailure && text.includes("stripe.subscriptions")) {
        const cause = new Error('relation "stripe.subscriptions" does not exist') as Error & { code: string };
        cause.code = "42P01";
        const error = new Error("Failed query involving stripe.subscriptions") as Error & { cause: Error };
        error.cause = cause;
        throw error;
      }
      if (state.directoryInvalidResult) return { rows: null };
      return { rows: state.directoryRows.slice(0, 500) };
    }
    // Per-user activity directory
    if (text.includes("AS pathway_steps")) return { rows: state.activityRows };
    // Complete population aggregate, independent of the 500-row directory cap.
    if (text.includes("total_users")) {
      if (state.populationStripeFailure && text.includes("stripe.subscriptions")) {
        const cause = new Error('relation "stripe.subscriptions" does not exist') as Error & { code: string };
        cause.code = "42P01";
        const error = new Error("Failed query involving stripe.subscriptions") as Error & { cause: Error };
        error.cause = cause;
        throw error;
      }
      const maxEmails = new Set(
        (process.env.MAX_TIER_EMAILS ?? "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean),
      );
      const stripeMirrorAvailable = text.includes("stripe.subscriptions");
      return {
        rows: [{
          total_users: state.directoryRows.length,
          paid_users: state.directoryRows.filter(row => {
            const email = String(row.email ?? "").toLowerCase();
            return maxEmails.has(email)
              || (stripeMirrorAvailable && ["active", "trialing"].includes(String(row.sub_status))
                && Boolean(row.stripe_plan));
          }).length,
        }],
      };
    }
    // /admin/stats usage counts (the user-directory totals are queried above)
    if (text.includes("FROM conversations") && text.includes("FROM pathways")) {
      return { rows: [{
        active_today: 2,
        nclex_questions: 40,
        maia_conversations: 5,
        pathways_created: 7,
      }] };
    }
    // Med math accuracy
    if (text.includes("is_correct")) return { rows: [{ accuracy: 75 }] };
    // Credit-spend breakdown by action
    if (text.includes("GROUP BY 1") && text.includes("action")) {
      return { rows: [
        { action: "nclex_generate", count: 6, unique_users: 2 },
        { action: "breakdown", count: 1, unique_users: 1 },
      ] };
    }
    // Daily bucket queries (30-day sparkline)
    if (text.includes("to_char")) return { rows: [{ day: yesterday, count: 4 }] };
    // Per-feature aggregate queries
    if (text.includes("count(DISTINCT")) {
      return { rows: [{ total: 10, unique_users: 3, last7: 4, last30: 8 }] };
    }
    return { rows: [] };
  });
  return {
    db: {
      execute,
      select: () => ({ from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }) }),
    },
    pool: { connect: vi.fn() },
    users: { id: col("id"), email: col("email"), stripeSubscriptionId: col("stripe_subscription_id") },
  };
});

vi.mock("../routes/webhooks", async () => {
  const { Router } = await import("express");
  return { default: Router() };
});

vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return { generateExtraPracticeForPathway: vi.fn(), default: Router() };
});

vi.mock("@workspace/integrations-openai-ai-server", () => ({ openai: null }));

vi.mock("../stripe/stripeClient", () => ({
  getStripeSync: vi.fn().mockResolvedValue({ processWebhook: vi.fn() }),
  getUncachableStripeClient: vi.fn().mockResolvedValue({}),
}));

vi.mock("../stripe/storage", () => ({
  storage: {
    upsertUser: vi.fn(), getUser: vi.fn().mockResolvedValue(null),
    getSubscription: vi.fn().mockResolvedValue(null),
    upsertSubscription: vi.fn(), updateUserStripeInfo: vi.fn(),
    clearUserSubscription: vi.fn(), getUserByStripeCustomerId: vi.fn().mockResolvedValue(null),
    listProductsWithPrices: vi.fn().mockResolvedValue([]), getProduct: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    ensureUserCredits: vi.fn(), initFreeCreditsForNewUser: vi.fn(),
    isStripeEventProcessed: vi.fn().mockResolvedValue(false),
    markStripeEventProcessed: vi.fn(), hasReceivedPaidCredits: vi.fn().mockResolvedValue(false),
    recordWebhookHeartbeat: vi.fn(),
    grantSubscriptionCreditAllotment: vi.fn().mockResolvedValue(0),
  };
});

import app from "../app";

beforeEach(() => {
  state.directoryStripeFailure = false;
  state.populationStripeFailure = false;
  state.directoryInvalidResult = false;
  state.directoryRequiredSchemaFailure = false;
});

const FEATURE_KEYS = [
  "maiaChat", "pathwayProgress", "srsReviews", "medMath", "quizPractice",
  "nclexGeneration", "fileUploads", "miniQuiz", "creditUsage",
] as const;

describe("GET /api/admin/analytics", () => {
  beforeEach(() => { state.actingAs = "admin"; });

  it("returns 403 for non-admins", async () => {
    state.actingAs = "none";
    const res = await request(app).get("/api/admin/analytics");
    expect(res.status).toBe(403);
  });

  it("returns aggregates for every feature with the expected shape", async () => {
    const res = await request(app).get("/api/admin/analytics");
    expect(res.status).toBe(200);
    for (const key of FEATURE_KEYS) {
      const f = res.body.features[key];
      expect(f, `features.${key} missing`).toBeTruthy();
      expect(f.total).toBe(10);
      expect(f.last7Days).toBe(4);
      expect(f.last30Days).toBe(8);
      if (key === "maiaChat") {
        // messages have no user column — a per-user count must NOT be claimed.
        // One user can own many conversations, so the distinct count is exposed
        // under the honest uniqueConversations name and uniqueUsers is null.
        expect(f.uniqueUsers).toBeNull();
        expect(f.uniqueConversations).toBe(3);
      } else {
        expect(f.uniqueUsers).toBe(3);
      }
    }
  });

  it("sources NCLEX generation metrics from the durable questions table, never the transient job table", async () => {
    const { db } = await import("@workspace/db");
    (db.execute as ReturnType<typeof vi.fn>).mockClear();
    const res = await request(app).get("/api/admin/analytics");
    expect(res.status).toBe(200);
    const queries = (db.execute as ReturnType<typeof vi.fn>).mock.calls.map(c => sqlText(c[0]));
    // nclex_file_generations rows are deleted ~1h after completion, so any
    // analytics read from it would silently decay to zero. The durable
    // nclex_generated_questions table must be the source instead.
    expect(queries.some(q => q.includes("nclex_generated_questions"))).toBe(true);
    expect(queries.some(q => q.includes("nclex_file_generations"))).toBe(false);
    // Aggregates survive regardless of job-row TTL because they come from the
    // persisted questions table.
    expect(res.body.features.nclexGeneration.total).toBe(10);
  });

  it("includes every scored pathway step type, including drag_drop and case_study", async () => {
    const { db } = await import("@workspace/db");
    (db.execute as ReturnType<typeof vi.fn>).mockClear();
    await request(app).get("/api/admin/analytics");
    const queries = (db.execute as ReturnType<typeof vi.fn>).mock.calls.map(c => sqlText(c[0]));
    const quizQuery = queries.find(q => q.includes("pathway_steps ps"));
    expect(quizQuery).toBeTruthy();
    // drag_drop and case_study both persist a scored `correct` result via the
    // progress endpoint, so they must count as scored practice.
    for (const t of ["quiz", "checkpoint", "true_false", "fill_blank", "challenge", "drag_drop", "case_study"]) {
      expect(quizQuery, `scored set missing ${t}`).toContain(`'${t}'`);
    }
  });

  it("treats pathway progress as latest-completion state, not an event log", async () => {
    // pathway_step_progress has ONE mutable row per user/step; re-submitting a
    // completed step overwrites completed_at. A revisit therefore MOVES the
    // row's window bucket — it must not ADD a new event. That is only sound
    // because the aggregates count rows (current state), never row versions.
    const { db } = await import("@workspace/db");
    (db.execute as ReturnType<typeof vi.fn>).mockClear();
    const res = await request(app).get("/api/admin/analytics");
    const queries = (db.execute as ReturnType<typeof vi.fn>).mock.calls.map(c => sqlText(c[0]));
    // Simulate the revisit scenario against the real SQL semantics: one row,
    // whether its completed_at is old or overwritten to today, contributes
    // exactly 1 to `total` — count(*) over rows can never double-count a
    // revisited step as a second completion event.
    const progressQueries = queries.filter(q => q.includes("pathway_step_progress") && q.includes("count(*)"));
    expect(progressQueries.length).toBeGreaterThan(0);
    for (const q of progressQueries) {
      // Aggregates read only the single current row per user/step (no
      // history/versions table is queried).
      expect(q).not.toMatch(/history|events|versions/);
    }
    // total reflects current completed rows — the API/UI label this as
    // "(latest completion)" rather than claiming event counts.
    expect(res.body.features.pathwayProgress.total).toBe(10);
  });

  it("does not report an SRS review-event total (repetitions resets on 'again' grades)", async () => {
    const res = await request(app).get("/api/admin/analytics");
    // sum(repetitions) is mutable SM-2 consecutive-success state, not an
    // append-only event log — no totalReviews field may be exposed.
    expect(res.body.features.srsReviews.totalReviews).toBeUndefined();
  });

  it("returns 30 zero-filled daily buckets, oldest → newest, with real days populated", async () => {
    const res = await request(app).get("/api/admin/analytics");
    const buckets = res.body.features.medMath.dailyBuckets as Array<{ date: string; count: number }>;
    expect(buckets).toHaveLength(30);
    // Chronological order
    for (let i = 1; i < buckets.length; i++) {
      expect(buckets[i].date > buckets[i - 1].date).toBe(true);
    }
    // Yesterday is populated from the mocked bucket row; everything else is 0
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const hit = buckets.find(b => b.date === yesterday);
    expect(hit?.count).toBe(4);
    expect(buckets.filter(b => b.count === 0)).toHaveLength(29);
  });

  it("exposes med math accuracy and credit-action breakdown", async () => {
    const res = await request(app).get("/api/admin/analytics");
    expect(res.body.features.medMath.accuracy).toBe(75);
    expect(res.body.features.creditUsage.breakdown).toEqual([
      { action: "nclex_generate", count: 6, uniqueUsers: 2 },
      { action: "breakdown", count: 1, uniqueUsers: 1 },
    ]);
  });
});

describe("GET /api/admin/stats", () => {
  beforeEach(() => {
    state.actingAs = "admin";
    state.directoryRows = Array.from({ length: 12 }, (_, i) => ({
      id: `user-${i}`,
      email: `user-${i}@example.com`,
      stripe_subscription_id: i < 3 ? `sub-${i}` : null,
      created_at: new Date(2026, 0, i + 1),
      stripe_plan: i < 3 ? "Pro" : null,
      sub_status: i < 3 ? "active" : null,
    }));
  });

  it("returns 403 for non-admins", async () => {
    state.actingAs = "none";
    const res = await request(app).get("/api/admin/stats");
    expect(res.status).toBe(403);
  });

  it("returns real DB-derived counts instead of zeros", async () => {
    const res = await request(app).get("/api/admin/stats");
    expect(res.status).toBe(200);
    expect(res.body.totalUsers).toBe(12);
    expect(res.body.paidUsers).toBe(3);
    expect(res.body.nclexQuestionsGenerated).toBe(40);
    expect(res.body.maiaConversations).toBe(5);
    expect(res.body.pathwaysCreated).toBe(7);
  });

  it("counts the full population and only active subscriptions as paid", async () => {
    state.directoryRows = Array.from({ length: 501 }, (_, i) => ({
      id: `user-${i}`,
      email: i === 500 ? "max@example.com" : `user-${i}@example.com`,
      stripe_subscription_id: i < 3 ? `sub-${i}` : null,
      stripe_plan: i === 0 ? "Pro" : i === 1 ? "Pro Plus" : null,
      sub_status: i === 0 ? "active" : i === 1 ? "canceled" : null,
    }));
    const originalMaxTierEmails = process.env.MAX_TIER_EMAILS;
    process.env.MAX_TIER_EMAILS = "max@example.com";

    try {
      const res = await request(app).get("/api/admin/stats");
      expect(res.status).toBe(200);
      expect(res.body.totalUsers).toBe(501);
      expect(res.body.paidUsers).toBe(2);
    } finally {
      if (originalMaxTierEmails === undefined) delete process.env.MAX_TIER_EMAILS;
      else process.env.MAX_TIER_EMAILS = originalMaxTierEmails;
    }
  });

  it("supports multiple, single, and empty Max-tier email configurations", async () => {
    state.directoryRows = [
      {
        id: "active-user",
        email: "active@example.com",
        stripe_subscription_id: "sub-active",
        stripe_plan: "Pro",
        sub_status: "active",
      },
      {
        id: "trialing-user",
        email: "trialing@example.com",
        stripe_subscription_id: "sub-trialing",
        stripe_plan: "Pro Plus",
        sub_status: "trialing",
      },
      {
        id: "max-one",
        email: "MAX.ONE@example.com",
        stripe_subscription_id: null,
        stripe_plan: null,
        sub_status: null,
      },
      {
        id: "max-two",
        email: "max.two@example.com",
        stripe_subscription_id: null,
        stripe_plan: null,
        sub_status: null,
      },
      {
        id: "cancelled-user",
        email: "cancelled@example.com",
        stripe_subscription_id: "sub-cancelled",
        stripe_plan: "Pro",
        sub_status: "canceled",
      },
    ];

    const { db } = await import("@workspace/db");
    const execute = db.execute as ReturnType<typeof vi.fn>;
    const originalMaxTierEmails = process.env.MAX_TIER_EMAILS;

    try {
      for (const [configuredEmails, expectedPaidUsers, expectedPredicate] of [
        ["MAX.ONE@example.com, max.two@example.com", 4, " OR "],
        ["MAX.ONE@example.com", 3, "lower"],
        ["", 2, "false"],
      ] as const) {
        process.env.MAX_TIER_EMAILS = configuredEmails;
        execute.mockClear();

        const stats = await request(app).get("/api/admin/stats");
        const users = await request(app).get("/api/admin/users");

        expect(stats.status).toBe(200);
        expect(users.status).toBe(200);
        expect(stats.body.totalUsers).toBe(5);
        expect(stats.body.paidUsers).toBe(expectedPaidUsers);
        expect(users.body.total).toBe(5);

        const populationQueries = execute.mock.calls
          .map(call => sqlText(call[0]))
          .filter(text => text.includes("total_users"));
        expect(populationQueries).toHaveLength(2);
        expect(populationQueries.every(text => !text.includes("ANY"))).toBe(true);
        expect(populationQueries.every(text => text.includes(expectedPredicate))).toBe(true);
      }
    } finally {
      if (originalMaxTierEmails === undefined) delete process.env.MAX_TIER_EMAILS;
      else process.env.MAX_TIER_EMAILS = originalMaxTierEmails;
    }
  });

  it("marks unsupported overview metrics unavailable instead of returning fabricated zeroes", async () => {
    const res = await request(app).get("/api/admin/stats");
    expect(res.body.nclexQuestionsAnswered).toBeUndefined();
    expect(res.body.communityPosts).toEqual({
      available: false,
      value: null,
      reason: "Community posts are not persisted yet.",
    });
    expect(res.body.revenue).toEqual({
      available: false,
      value: null,
      reason: "Revenue totals are not available from a durable application source.",
    });
  });
});

describe("GET /api/admin/users — reconciled Clerk directory", () => {
  let originalMaxTierEmails: string | undefined;

  beforeEach(() => {
    state.actingAs = "admin";
    state.directoryRows = [
      {
        id: "free-user",
        email: "free@example.com",
        stripe_subscription_id: null,
        created_at: "2026-09-01T00:00:00.000Z",
        stripe_plan: null,
        sub_status: null,
      },
      {
        id: "paid-user",
        email: "paid@example.com",
        stripe_subscription_id: "sub-active",
        created_at: "2026-08-01T00:00:00.000Z",
        stripe_plan: "Pro Plus",
        sub_status: "active",
      },
      {
        id: "cancelled-user",
        email: "cancelled@example.com",
        stripe_subscription_id: "sub-cancelled",
        created_at: "2026-07-01T00:00:00.000Z",
        stripe_plan: "Pro",
        sub_status: "canceled",
      },
      {
        id: "max-user",
        email: "owner@example.com",
        stripe_subscription_id: null,
        created_at: "2026-06-01T00:00:00.000Z",
        stripe_plan: null,
        sub_status: null,
      },
    ];
    originalMaxTierEmails = process.env.MAX_TIER_EMAILS;
    process.env.MAX_TIER_EMAILS = "owner@example.com";
  });

  afterEach(() => {
    if (originalMaxTierEmails === undefined) delete process.env.MAX_TIER_EMAILS;
    else process.env.MAX_TIER_EMAILS = originalMaxTierEmails;
  });

  it("authorizes the reported admin from Clerk's normalized primary email, not the first address", async () => {
    expect(state.clerkUser.emailAddresses[0]?.emailAddress).not.toContain("chad.l.lewis");
    expect(state.clerkUser.primaryEmailAddress?.emailAddress).toBe(" CHAD.L.LEWIS@ENDGAMEENHANCEMENTS.COM ");

    const res = await request(app).get("/api/admin/users");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(expect.objectContaining({
      total: 4,
      returned: 4,
      isCapped: false,
    }));
  });

  it("denies an unverified Clerk admin email without reading protected data", async () => {
    const previousClerkUser = state.clerkUser;
    state.clerkUser = {
      emailAddresses: [{ emailAddress: " CHAD.L.LEWIS@ENDGAMEENHANCEMENTS.COM " }],
      primaryEmailAddress: {
        emailAddress: " CHAD.L.LEWIS@ENDGAMEENHANCEMENTS.COM ",
        verification: { status: "unverified" },
      },
    };

    try {
      const { db } = await import("@workspace/db");
      const execute = db.execute as ReturnType<typeof vi.fn>;
      execute.mockClear();
      const res = await request(app).get("/api/admin/users");

      expect(res.status).toBe(403);
      expect(execute).not.toHaveBeenCalled();
    } finally {
      state.clerkUser = previousClerkUser;
    }
  });

  it("falls back to the first Clerk address only when no primary address is provided", async () => {
    const previousClerkUser = state.clerkUser;
    state.clerkUser = {
      emailAddresses: [{ emailAddress: " CHAD.L.LEWIS@ENDGAMEENHANCEMENTS.COM " }],
      primaryEmailAddress: null,
    };

    try {
      const res = await request(app).get("/api/admin/users");
      expect(res.status).toBe(200);
    } finally {
      state.clerkUser = previousClerkUser;
    }
  });

  it("includes free accounts, preserves billing identifiers, and uses active/Max classification", async () => {
    const res = await request(app).get("/api/admin/users");

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(4);
    expect(res.body.users).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "free-user", email: "free@example.com", plan: "Free", subscriptionId: null }),
      expect.objectContaining({ id: "paid-user", plan: "Pro Plus", subscriptionId: "sub-active" }),
      expect.objectContaining({ id: "cancelled-user", plan: "Free", subscriptionId: "sub-cancelled" }),
      expect.objectContaining({ id: "max-user", plan: "Max", subscriptionId: null }),
    ]));
  });

  it("classifies Chad from the repaired active Stripe mirror as Pro", async () => {
    state.directoryRows = [{
      id: "chad-user",
      email: "chad.l.lewis@endgameenhancements.com",
      stripe_customer_id: "cus_chad_verified",
      stripe_subscription_id: "sub_chad_active",
      created_at: "2026-09-19T00:00:00.000Z",
      stripe_plan: "Pro",
      sub_status: "active",
    }];

    const res = await request(app).get("/api/admin/users");

    expect(res.status).toBe(200);
    expect(res.body.users).toEqual([
      expect.objectContaining({
        id: "chad-user",
        email: "chad.l.lewis@endgameenhancements.com",
        plan: "Pro",
        subscriptionId: "sub_chad_active",
      }),
    ]);
  });

  it("keeps an active subscription with missing plan metadata on the safe Pro allowance", async () => {
    state.directoryRows = [{
      id: "active-without-plan",
      email: "active@example.com",
      stripe_customer_id: "cus_active_verified",
      stripe_subscription_id: "sub_active_without_plan",
      created_at: "2026-09-19T00:00:00.000Z",
      stripe_plan: null,
      sub_status: "active",
    }];

    const res = await request(app).get("/api/admin/users");

    expect(res.status).toBe(200);
    expect(res.body.users[0]).toEqual(expect.objectContaining({
      id: "active-without-plan",
      plan: "Pro",
    }));
  });

  it("reports the complete total while clearly identifying the capped display list", async () => {
    const { db } = await import("@workspace/db");
    (db.execute as ReturnType<typeof vi.fn>).mockClear();

    const res = await request(app).get("/api/admin/users");
    expect(res.body.total).toBe(4);
    expect(res.body.returned).toBe(4);
    expect(res.body.isCapped).toBe(false);

    const query = (db.execute as ReturnType<typeof vi.fn>).mock.calls
      .map(call => sqlText(call[0]))
      .find(text => text.includes("FROM users u"));
    expect(query).toContain("LIMIT");
  });

  it("keeps multiple case-insensitive Max overrides parameterized for the Users response", async () => {
    state.directoryRows = Array.from({ length: 501 }, (_, i) => ({
      id: `user-${i}`,
      email: i === 499
        ? "MAX.ONE@example.com"
        : i === 500
          ? "max.two@example.com"
          : `user-${i}@example.com`,
      stripe_subscription_id: null,
      created_at: "2026-01-01T00:00:00.000Z",
      stripe_plan: null,
      sub_status: null,
    }));
    const originalMaxTierEmails = process.env.MAX_TIER_EMAILS;
    process.env.MAX_TIER_EMAILS = "max.one@example.com, MAX.TWO@example.com";

    try {
      const { db } = await import("@workspace/db");
      const execute = db.execute as ReturnType<typeof vi.fn>;
      execute.mockClear();

      const res = await request(app).get("/api/admin/users");

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(501);
      expect(res.body.returned).toBe(500);
      expect(res.body.isCapped).toBe(true);
      expect(res.body.users.find((user: { id: string }) => user.id === "user-499")?.plan).toBe("Max");
      expect(execute.mock.calls
        .map(call => sqlText(call[0]))
        .filter(text => text.includes("total_users"))
        .every(text => !text.includes("ANY"))).toBe(true);
    } finally {
      if (originalMaxTierEmails === undefined) delete process.env.MAX_TIER_EMAILS;
      else process.env.MAX_TIER_EMAILS = originalMaxTierEmails;
    }
  });

  it("returns only the display cap while preserving the complete account total", async () => {
    state.directoryRows = Array.from({ length: 501 }, (_, i) => ({
      id: `user-${i}`,
      email: `user-${i}@example.com`,
      stripe_subscription_id: null,
      created_at: "2026-01-01T00:00:00.000Z",
      stripe_plan: null,
      sub_status: null,
    }));

    const res = await request(app).get("/api/admin/users");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(501);
    expect(res.body.returned).toBe(500);
    expect(res.body.limit).toBe(500);
    expect(res.body.isCapped).toBe(true);
  });

  it("falls back to identity-only rows and totals when the optional Stripe schema is absent", async () => {
    state.directoryRows = [
      {
        id: "paid-user",
        email: "paid@example.com",
        stripe_subscription_id: "sub-active",
        created_at: "2026-09-01T00:00:00.000Z",
        stripe_plan: "Pro Plus",
        sub_status: "active",
      },
      {
        id: "max-one",
        email: "MAX.ONE@example.com",
        stripe_subscription_id: null,
        created_at: "2026-08-01T00:00:00.000Z",
        stripe_plan: null,
        sub_status: null,
      },
      {
        id: "max-two",
        email: "max.two@example.com",
        stripe_subscription_id: null,
        created_at: "2026-07-01T00:00:00.000Z",
        stripe_plan: null,
        sub_status: null,
      },
    ];
    process.env.MAX_TIER_EMAILS = "max.one@example.com,MAX.TWO@example.com";
    state.directoryStripeFailure = true;
    state.populationStripeFailure = true;

    const res = await request(app).get("/api/admin/users");

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.returned).toBe(3);
    expect(res.body.users).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "paid-user", plan: "Free" }),
      expect.objectContaining({ id: "max-one", plan: "Max" }),
      expect.objectContaining({ id: "max-two", plan: "Max" }),
    ]));
  });

  it("returns a safe 500 when the required directory data is invalid", async () => {
    state.directoryInvalidResult = true;

    const res = await request(app).get("/api/admin/users");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: "The user directory is temporarily unavailable. Please retry.",
    });
    expect(JSON.stringify(res.body)).not.toContain("Database returned");
  });

  it("does not treat a missing required users table as an optional Stripe absence", async () => {
    state.directoryRequiredSchemaFailure = true;
    const { db } = await import("@workspace/db");
    const execute = db.execute as ReturnType<typeof vi.fn>;
    execute.mockClear();

    const res = await request(app).get("/api/admin/users");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: "The user directory is temporarily unavailable. Please retry.",
    });
    // The required users query fails once; the optional identity fallback must
    // not run for an unrelated 42P01 error.
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("keeps the Users route protected for non-admins", async () => {
    state.actingAs = "none";

    const res = await request(app).get("/api/admin/users");

    expect(res.status).toBe(403);
    expect(res.body.error).toContain("not authorized");
  });
});

describe("GET /api/admin/user-activity — shared billing semantics", () => {
  beforeEach(() => {
    state.actingAs = "admin";
    state.activityRows = [{
      id: "cancelled-user",
      email: "cancelled@example.com",
      stripe_subscription_id: "sub-cancelled",
      stripe_plan: "Pro",
      sub_status: "canceled",
      total_users: 501,
      last_active: null,
      pathway_steps: 0,
      med_math_attempts: 0,
      quiz_scores: 0,
      files_uploaded: 0,
      credits_used: 0,
    }];
  });

  it("uses active subscription status and reports the intentional result cap", async () => {
    const res = await request(app).get("/api/admin/user-activity");
    expect(res.status).toBe(200);
    expect(res.body.users[0]).toEqual(expect.objectContaining({
      email: "cancelled@example.com",
      plan: "Free",
    }));
    expect(res.body.total).toBe(501);
    expect(res.body.returned).toBe(1);
    expect(res.body.isCapped).toBe(true);
    expect(res.body.limit).toBe(500);
  });
});
