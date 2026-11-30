import { Router } from "express";
import type { Request, Response } from "express";
import { clerkClient } from "@clerk/express";
import { db, pathways, users } from "@workspace/db";
import { desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { getPlanNameFromPriceId, getPaidAllotmentForPlan } from "../stripe/priceConfig";
import { getUncachableStripeClient } from "../stripe/stripeClient";
import { storage } from "../stripe/storage";
import { logger } from "../lib/logger";
import { WebhookHandlers } from "../stripe/webhookHandlers";
import { isAdmin } from "../lib/admin";
import { adminSettings } from "../lib/adminSettings";
import { getClerkDirectorySyncHealth } from "../lib/clerkUserDirectory";
import {
  getAiControlState,
  getAiUsageReport,
  setAiEnabled,
} from "../lib/aiUsage";
import {
  ENTITLED_SUBSCRIPTION_STATUSES,
  getMaxTierEmails,
  resolvePlanName,
} from "../lib/planResolution";

/** Statuses that represent an entitlement-bearing Stripe subscription. */
const ACTIVE_STATUSES = ENTITLED_SUBSCRIPTION_STATUSES;
const ADMIN_DIRECTORY_LIMIT = 500;
const ADMIN_METRIC_UNAVAILABLE = {
  available: false as const,
  value: null,
  reason: "No durable application source is available for this metric.",
};

const router = Router();

class AdminUsersDataError extends Error {
  constructor(
    readonly stage: string,
    cause: unknown,
  ) {
    super("The admin user directory data source is unavailable.", { cause });
    this.name = "AdminUsersDataError";
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The Stripe mirror is optional in fresh development databases. Only errors
 * that identify that missing schema may use the Free/Max fallback; connection,
 * permission, malformed-query, and users-table errors must still fail loudly.
 */
function isMissingStripeSchemaError(error: unknown): boolean {
  const pending: unknown[] = [error];
  const seen = new Set<unknown>();

  // Drizzle can wrap PostgreSQL's 42P01 in a "Failed query" error and keep
  // the original code/message under `cause`. Walk the short error chain so a
  // missing optional mirror still reaches the identity-only fallback.
  while (pending.length > 0) {
    const candidate = pending.shift();
    if (!candidate || (typeof candidate !== "object" && typeof candidate !== "function") || seen.has(candidate)) {
      continue;
    }
    seen.add(candidate);

    const message = errorMessage(candidate).toLowerCase();
    const mentionsStripeSubscriptions =
      message.includes("stripe.subscriptions")
      || message.includes('"stripe"."subscriptions"')
      || (message.includes("stripe") && message.includes("subscriptions"));
    const code = String((candidate as { code?: unknown })?.code ?? "");
    if (mentionsStripeSubscriptions
      && (code === "42P01" || code === "3F000"
        || message.includes("does not exist")
        || message.includes("undefined table")
        || message.includes("relation"))) {
      return true;
    }

    const nested = candidate as { cause?: unknown; originalError?: unknown };
    if (nested.cause) pending.push(nested.cause);
    if (nested.originalError) pending.push(nested.originalError);
  }

  return false;
}

function readAdminRows(result: unknown, stage: string): Record<string, unknown>[] {
  const rows = (result as { rows?: unknown })?.rows;
  if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== "object" || Array.isArray(row))) {
    throw new AdminUsersDataError(stage, new Error("Database returned an invalid row set."));
  }
  return rows as Record<string, unknown>[];
}

function readAdminCount(value: unknown, stage: string): number {
  const count = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new AdminUsersDataError(stage, new Error("Database returned an invalid population count."));
  }
  return count;
}

function directoryPlan(row: Record<string, unknown>, maxEmails: Set<string>): string {
  return resolvePlanName({
    email: row.email,
    stripeCustomerId: row.stripe_customer_id,
    stripeSubscriptionId: row.stripe_subscription_id,
    subscriptionStatus: row.sub_status,
    subscriptionMetadata: row.stripe_plan ? { planName: row.stripe_plan } : null,
  }, maxEmails);
}

/**
 * Loads the exact directory scope shown in the Users tab. The Stripe mirror
 * join is optional because fresh development databases may not have its schema
 * yet; identity rows remain useful with Free/Max classification in that case.
 */
type AdminDirectoryLoad = {
  rows: Record<string, unknown>[];
  stripeMirrorAvailable: boolean;
};

async function loadAdminDirectoryRows(): Promise<AdminDirectoryLoad> {
  try {
    const rows = await db.execute(sql`
      SELECT
        u.id,
        u.email,
        u.stripe_customer_id,
        u.stripe_subscription_id,
        u.verified,
        u.created_at,
        s.metadata->>'planName' AS stripe_plan,
        s.status AS sub_status
      FROM users u
      LEFT JOIN stripe.subscriptions s ON s.id = u.stripe_subscription_id
      ORDER BY u.created_at DESC NULLS LAST, u.id DESC
      LIMIT ${ADMIN_DIRECTORY_LIMIT}
    `);
    return {
      rows: readAdminRows(rows, "directory.stripe-join"),
      stripeMirrorAvailable: true,
    };
  } catch (err) {
    if (!isMissingStripeSchemaError(err)) {
      logger.error({ stage: "directory.stripe-join", err: errorMessage(err) }, "admin/users directory query failed");
      throw new AdminUsersDataError("directory.stripe-join", err);
    }

    logger.warn(
      { stage: "directory.stripe-join", err: errorMessage(err) },
      "admin/users Stripe mirror unavailable; using identity-only directory",
    );
    try {
      const rows = await db.execute(sql`
        SELECT id, email, stripe_subscription_id, verified, created_at
        FROM users
        ORDER BY created_at DESC NULLS LAST, id DESC
        LIMIT ${ADMIN_DIRECTORY_LIMIT}
      `);
      return {
        rows: readAdminRows(rows, "directory.identity-fallback").map(row => ({
          ...row,
          stripe_plan: null,
          sub_status: null,
        })),
        stripeMirrorAvailable: false,
      };
    } catch (fallbackError) {
      logger.error(
        { stage: "directory.identity-fallback", err: errorMessage(fallbackError) },
        "admin/users identity directory fallback failed",
      );
      throw new AdminUsersDataError("directory.identity-fallback", fallbackError);
    }
  }
}

type AdminPopulationSummary = {
  totalUsers: number;
  paidUsers: number;
  stripeMirrorAvailable: boolean;
};

/**
 * Counts the complete local account population independently of the capped
 * directory response. The same active subscription and Max-email rules used
 * by directoryPlan are applied in SQL so overview totals do not depend on
 * which 500 accounts happen to be displayed.
 */
async function loadAdminPopulationSummary(
  maxEmails: Set<string>,
  options: { stripeMirrorAvailable?: boolean } = {},
): Promise<AdminPopulationSummary> {
  const maxEmailPredicate = maxEmails.size > 0
    ? sql`(${sql.join(
        Array.from(maxEmails, email => sql`lower(coalesce(u.email, '')) = ${email}`),
        sql` OR `,
      )})`
    : sql`false`;

  const loadWithoutStripe = async (): Promise<AdminPopulationSummary> => {
    try {
      const result = await db.execute(sql`
        SELECT
          count(*)::int AS total_users,
          count(*) FILTER (WHERE ${maxEmailPredicate})::int AS paid_users
        FROM users u
      `);
      const row = readAdminRows(result, "population.identity-fallback")[0] ?? {};
      return {
        totalUsers: readAdminCount(row.total_users, "population.identity-fallback"),
        paidUsers: readAdminCount(row.paid_users, "population.identity-fallback"),
        stripeMirrorAvailable: false,
      };
    } catch (fallbackError) {
      logger.error(
        { stage: "population.identity-fallback", err: errorMessage(fallbackError) },
        "admin/users population fallback failed",
      );
      throw new AdminUsersDataError("population.identity-fallback", fallbackError);
    }
  };

  if (options.stripeMirrorAvailable === false) return loadWithoutStripe();

  try {
    const result = await db.execute(sql`
      SELECT
        count(*)::int AS total_users,
        count(*) FILTER (
          WHERE ${maxEmailPredicate}
             OR (
               s.status IN ('active', 'trialing')
               AND coalesce(s.metadata->>'planName', '') <> 'Free'
             )
        )::int AS paid_users
      FROM users u
      LEFT JOIN stripe.subscriptions s ON s.id = u.stripe_subscription_id
    `);
    const row = readAdminRows(result, "population.stripe-join")[0] ?? {};
    return {
      totalUsers: readAdminCount(row.total_users, "population.stripe-join"),
      paidUsers: readAdminCount(row.paid_users, "population.stripe-join"),
      stripeMirrorAvailable: true,
    };
  } catch (err) {
    if (!isMissingStripeSchemaError(err)) {
      logger.error({ stage: "population.stripe-join", err: errorMessage(err) }, "admin/users population query failed");
      throw new AdminUsersDataError("population.stripe-join", err);
    }

    logger.warn(
      { stage: "population.stripe-join", err: errorMessage(err) },
      "admin/users Stripe mirror unavailable for population; using identity-only totals",
    );
    return loadWithoutStripe();
  }
}

/**
 * Strict variant of syncClerkPlan for admin use: throws if Clerk rejects the
 * update so the endpoint returns a 500 rather than silently claiming success.
 */
async function syncClerkPlanStrict(userId: string, plan: string): Promise<void> {
  await clerkClient.users.updateUser(userId, {
    publicMetadata: { plan },
  });
  logger.info({ userId, plan }, "admin/syncClerkPlanStrict: publicMetadata.plan updated");
}

router.get("/admin/stats", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    const maxEmails = getMaxTierEmails();
    const [population, result] = await Promise.all([
      loadAdminPopulationSummary(maxEmails),
      db.execute(sql`
      SELECT
        (SELECT count(DISTINCT user_id)::int FROM pathway_step_progress
          WHERE completed_at >= now() - interval '1 day')                                  AS active_today,
        (SELECT count(*)::int FROM nclex_generated_questions)                              AS nclex_questions,
        (SELECT count(*)::int FROM conversations)                                          AS maia_conversations,
        (SELECT count(*)::int FROM pathways)                                               AS pathways_created
      `),
    ]);
    const row = (result as unknown as { rows: Record<string, number>[] }).rows[0] ?? {};
    res.json({
      totalUsers: population.totalUsers,
      paidUsers: population.paidUsers,
      activeToday: row.active_today ?? 0,
      nclexQuestionsGenerated: row.nclex_questions ?? 0,
      maiaConversations: row.maia_conversations ?? 0,
      pathwaysCreated: row.pathways_created ?? 0,
      // Community threads live in an in-memory demo store (no durable table).
      communityPosts: {
        ...ADMIN_METRIC_UNAVAILABLE,
        reason: "Community posts are not persisted yet.",
      },
      revenue: {
        ...ADMIN_METRIC_UNAVAILABLE,
        reason: "Revenue totals are not available from a durable application source.",
      },
      directorySync: getClerkDirectorySyncHealth(),
    });
  } catch (err: any) {
    logger.error({ err: err?.message }, "admin/stats error");
    res.status(500).json({ error: "Admin statistics are temporarily unavailable. Please retry." });
  }
});

/** GET /admin/settings */
router.get("/admin/settings", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    const aiControl = await getAiControlState();
    res.json({
      ...adminSettings,
      aiEnabled: aiControl.effectiveEnabled,
      aiKillSwitchForcedOff: aiControl.forcedOff,
    });
  } catch (err: any) {
    logger.error({ err: err?.message }, "admin/settings could not load persisted AI setting");
    res.status(500).json({ error: "Platform settings are temporarily unavailable. Please retry." });
  }
});

/** PATCH /admin/settings */
router.patch("/admin/settings", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const updates = req.body ?? {};
  if (typeof updates.aiEnabled === "boolean") {
    try {
      await setAiEnabled(updates.aiEnabled);
    } catch (err: any) {
      logger.error({ err: err?.message }, "admin/settings could not persist AI setting");
      res.status(500).json({ error: "AI settings could not be saved. Please retry." });
      return;
    }
  }
  for (const key of Object.keys(updates)) {
    if (key !== "aiEnabled" && key in adminSettings && typeof updates[key] === "boolean") {
      adminSettings[key] = updates[key];
    }
  }
  try {
    const aiControl = await getAiControlState();
    res.json({
      ...adminSettings,
      aiEnabled: aiControl.effectiveEnabled,
      aiKillSwitchForcedOff: aiControl.forcedOff,
    });
  } catch (err: any) {
    logger.error({ err: err?.message }, "admin/settings could not reload persisted AI setting");
    res.status(500).json({ error: "Platform settings are temporarily unavailable. Please retry." });
  }
});

router.get("/admin/ai-usage", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const days = Number(req.query.days ?? 30);
  if (![7, 30, 90].includes(days)) {
    res.status(400).json({ error: "days must be 7, 30, or 90" });
    return;
  }
  const includeInternal = req.query.includeInternal === "true";

  try {
    const rows = await getAiUsageReport(days, includeInternal);
    res.json({ days, includeInternal, rows });
  } catch (err: any) {
    logger.error({ err: err?.message }, "admin/ai-usage report failed");
    res.status(500).json({ error: "AI usage report is temporarily unavailable. Please retry." });
  }
});

/** Per-feature aggregate shape returned by /admin/analytics. */
interface FeatureStats {
  total: number;
  uniqueUsers: number;
  last7Days: number;
  last30Days: number;
  /** Last 30 days, oldest → newest, one entry per day. */
  dailyBuckets: Array<{ date: string; count: number }>;
}

/**
 * Computes total / unique-user / windowed counts plus 30-day daily buckets
 * for one event source. `fromClause`, `tsCol`, `userCol`, and `where` are
 * code-controlled identifiers (never user input), so sql.raw is safe here.
 */
async function featureStats(
  fromClause: string,
  tsCol: string,
  userCol: string,
  where?: string,
): Promise<FeatureStats> {
  const baseWhere = where ? `WHERE ${where}` : "";
  const aggRes = await db.execute(sql.raw(`
    SELECT
      count(*)::int AS total,
      count(DISTINCT ${userCol})::int AS unique_users,
      count(*) FILTER (WHERE ${tsCol} >= now() - interval '7 days')::int AS last7,
      count(*) FILTER (WHERE ${tsCol} >= now() - interval '30 days')::int AS last30
    FROM ${fromClause} ${baseWhere}
  `));
  const agg = (aggRes as unknown as { rows: Record<string, number>[] }).rows[0] ?? {};

  const bucketWhere = where
    ? `WHERE ${where} AND ${tsCol} >= now() - interval '30 days'`
    : `WHERE ${tsCol} >= now() - interval '30 days'`;
  const bucketRes = await db.execute(sql.raw(`
    SELECT to_char(date_trunc('day', ${tsCol}), 'YYYY-MM-DD') AS day, count(*)::int AS count
    FROM ${fromClause} ${bucketWhere}
    GROUP BY 1
  `));
  const bucketRows = (bucketRes as unknown as { rows: { day: string; count: number }[] }).rows;
  const byDay = new Map(bucketRows.map(r => [r.day, r.count]));

  const dailyBuckets: Array<{ date: string; count: number }> = [];
  const today = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    dailyBuckets.push({ date: key, count: byDay.get(key) ?? 0 });
  }

  return {
    total: agg.total ?? 0,
    uniqueUsers: agg.unique_users ?? 0,
    last7Days: agg.last7 ?? 0,
    last30Days: agg.last30 ?? 0,
    dailyBuckets,
  };
}

// All pathway step types that submit a scored (correct/incorrect) answer.
// drag_drop and case_study are included: both persist a `correct` result via
// the progress endpoint (drag_drop when all pairs are matched, case_study on
// the final sub-question).
const SCORED_STONE_TYPES =
  "('quiz','checkpoint','true_false','fill_blank','challenge','drag_drop','case_study')";

router.get("/admin/analytics", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    const [
      maiaChat,
      pathwayProgress,
      srsReviews,
      medMath,
      nclexPractice,
      nclexGeneration,
      fileUploads,
      miniQuiz,
      creditUsage,
    ] = await Promise.all([
      // messages has no user column — DISTINCT conversation_id is the closest
      // unique-participant proxy available (chat history is per-conversation).
      featureStats("messages", "created_at", "conversation_id", "role = 'user'"),
      // pathway_step_progress keeps ONE mutable row per user/step and the
      // progress endpoint overwrites completed_at when an already-completed
      // step is re-submitted. So these are "steps completed (by latest
      // completion)" — current state, NOT an append-only event history. The
      // UI labels them accordingly. Same applies to quizPractice below.
      featureStats("pathway_step_progress", "completed_at", "user_id", "completed = true"),
      // review_items stores one row per item with a mutable last_reviewed_at,
      // so these counts are "items reviewed" (by latest review date), NOT
      // review events. A true event total can't be reconstructed from this
      // table (repetitions is SM-2 consecutive-success state that resets on
      // an "again" grade), so no event total is reported.
      featureStats("review_items", "last_reviewed_at", "user_id", "last_reviewed_at IS NOT NULL"),
      featureStats("med_math_attempts", "created_at", "user_id"),
      // Scored pathway stone answers (quiz/checkpoint/etc). This is pathway
      // quiz practice — NCLEX bank answers are not persisted anywhere, so they
      // cannot be counted without new event logging (out of scope).
      featureStats(
        "pathway_step_progress psp JOIN pathway_steps ps ON ps.id = psp.step_id",
        "psp.completed_at",
        "psp.user_id",
        `ps.type IN ${SCORED_STONE_TYPES} AND psp.completed = true`,
      ),
      // nclex_file_generations is a transient job-status table (rows older
      // than ~1h are deleted by the nclex route), so it cannot back durable
      // analytics. nclex_generated_questions persists every AI-generated
      // question, so the card counts questions generated, not jobs.
      featureStats("nclex_generated_questions", "created_at", "user_id"),
      featureStats("files", "created_at", "user_id"),
      featureStats("mini_quiz_scores", "created_at", "user_id"),
      featureStats("credit_transactions", "created_at", "user_id", "amount < 0"),
    ]);

    // Med math overall accuracy
    const accRes = await db.execute(sql`
      SELECT coalesce(round(avg(CASE WHEN is_correct THEN 100.0 ELSE 0 END))::int, 0) AS accuracy
      FROM med_math_attempts
    `);
    const accuracy = (accRes as unknown as { rows: { accuracy: number }[] }).rows[0]?.accuracy ?? 0;

    // Credit-spending breakdown by action
    const breakdownRes = await db.execute(sql`
      SELECT coalesce(action, 'other') AS action,
             count(*)::int AS count,
             count(DISTINCT user_id)::int AS unique_users
      FROM credit_transactions
      WHERE amount < 0
      GROUP BY 1
      ORDER BY 2 DESC
    `);
    const creditBreakdown = (breakdownRes as unknown as {
      rows: { action: string; count: number; unique_users: number }[];
    }).rows.map(r => ({ action: r.action, count: r.count, uniqueUsers: r.unique_users }));

    res.json({
      features: {
        // messages/conversations carry no user id, so a per-user count is not
        // possible — uniqueUsers is explicitly null and the distinct count is
        // exposed as uniqueConversations instead.
        maiaChat: {
          ...maiaChat,
          uniqueUsers: null,
          uniqueConversations: maiaChat.uniqueUsers,
        },
        pathwayProgress,
        srsReviews,
        medMath: { ...medMath, accuracy },
        quizPractice: nclexPractice,
        nclexGeneration,
        fileUploads,
        miniQuiz,
        creditUsage: { ...creditUsage, breakdown: creditBreakdown },
      },
    });
  } catch (err: any) {
    logger.error({ err: err?.message }, "admin/analytics error");
    res.status(500).json({ error: err?.message ?? "Unexpected error" });
  }
});

router.get("/admin/users", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    logger.warn({ stage: "authorization" }, "admin/users authorization denied");
    res.status(403).json({
      error: "You are not authorized to view the user directory. Sign in with an administrator account and retry.",
    });
    return;
  }
  try {
    const maxEmails = getMaxTierEmails();
    const directory = await loadAdminDirectoryRows();
    const population = await loadAdminPopulationSummary(maxEmails, {
      stripeMirrorAvailable: directory.stripeMirrorAvailable,
    });
    // If either independent read had to use the identity-only fallback, omit
    // subscription fields from the directory too. This keeps displayed plans
    // and paid totals internally consistent when the optional mirror is absent.
    const stripeMirrorAvailable = directory.stripeMirrorAvailable && population.stripeMirrorAvailable;
    const rawRows: Record<string, unknown>[] = stripeMirrorAvailable
      ? directory.rows
      : directory.rows.map(row => ({ ...row, stripe_plan: null, sub_status: null }));
    const result = rawRows.map(r => {
      return {
        id: r["id"] as string,
        email: (r["email"] as string | null) ?? null,
        plan: directoryPlan(r, maxEmails),
        verified: r["verified"] === true,
        createdAt: r["created_at"] as string | null,
        subscriptionId: r["stripe_subscription_id"] as string | null,
      };
    });

    res.json({
      users: result,
      total: population.totalUsers,
      returned: result.length,
      limit: ADMIN_DIRECTORY_LIMIT,
      isCapped: population.totalUsers > result.length,
      sync: getClerkDirectorySyncHealth(),
    });
  } catch (err: any) {
    const stage = err instanceof AdminUsersDataError ? err.stage : "response";
    logger.error({ stage, err: errorMessage(err) }, "admin/users request failed");
    res.status(500).json({
      error: "The user directory is temporarily unavailable. Please retry.",
    });
  }
});

router.patch("/admin/users/:id/verify", async (req: Request, res: Response): Promise<void> => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const userId = req.params.id as string;
  const { verified } = req.body ?? {};
  if (typeof verified !== "boolean") {
    res.status(400).json({ error: "verified must be a boolean" });
    return;
  }

  const [updatedUser] = await db.update(users)
    .set({ verified })
    .where(eq(users.id, userId))
    .returning({
      id: users.id,
      email: users.email,
      verified: users.verified,
      createdAt: users.createdAt,
    });

  if (!updatedUser) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  req.log.info({ userId, verified }, "admin updated user verification");
  res.json({
    user: {
      ...updatedUser,
      createdAt: updatedUser.createdAt?.toISOString?.() ?? null,
    },
  });
});

router.get("/admin/content", async (req: Request, res: Response): Promise<void> => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const content = await db.select({
    id: pathways.id,
    title: pathways.title,
    description: pathways.description,
    category: pathways.category,
    difficulty: pathways.difficulty,
    status: pathways.status,
    ownerEmail: users.email,
    createdAt: pathways.createdAt,
  })
    .from(pathways)
    .leftJoin(users, eq(pathways.userId, users.id))
    .where(eq(pathways.status, "pending"))
    .orderBy(desc(pathways.createdAt));

  res.json({
    pathways: content.map(pathway => ({
      ...pathway,
      createdAt: pathway.createdAt?.toISOString?.() ?? null,
    })),
    total: content.length,
  });
});

router.patch("/admin/content/:id", async (req: Request, res: Response): Promise<void> => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const pathwayId = req.params.id as string;
  const { action } = req.body ?? {};
  if (action !== "approve" && action !== "reject") {
    res.status(400).json({ error: "action must be either approve or reject" });
    return;
  }

  const [updatedPathway] = await db.update(pathways)
    .set({ status: action === "approve" ? "community" : "ai-generated" })
    .where(sql`${pathways.id} = ${pathwayId} AND ${pathways.status} = 'pending'`)
    .returning();

  if (!updatedPathway) {
    res.status(404).json({ error: "Pending pathway not found" });
    return;
  }

  req.log.info({ pathwayId, action }, "admin reviewed community pathway");
  res.json({
    pathway: {
      ...updatedPathway,
      createdAt: updatedPathway.createdAt?.toISOString?.() ?? undefined,
    },
  });
});

/**
 * GET /admin/user-activity
 *
 * Per-user activity summary: counts across all activity tables plus the most
 * recent activity timestamp. Ordered by most-recently active. Capped at 500
 * users (same cap as /admin/users).
 */
router.get("/admin/user-activity", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    const maxEmails = new Set(
      (process.env.MAX_TIER_EMAILS ?? "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean),
    );
    let result: unknown;
    try {
      result = await db.execute(sql`
      SELECT
        u.id,
        u.email,
        u.stripe_subscription_id,
        s.metadata->>'planName' AS stripe_plan,
        s.status AS sub_status,
        count(*) OVER()::int AS total_users,
        (SELECT count(*)::int FROM pathway_step_progress p WHERE p.user_id = u.id AND p.completed = true) AS pathway_steps,
        (SELECT count(*)::int FROM med_math_attempts m WHERE m.user_id = u.id)                            AS med_math_attempts,
        (SELECT count(*)::int FROM mini_quiz_scores q WHERE q.user_id = u.id)                             AS quiz_scores,
        (SELECT count(*)::int FROM files f WHERE f.user_id = u.id)                                        AS files_uploaded,
        (SELECT coalesce(sum(-c.amount), 0)::int FROM credit_transactions c
          WHERE c.user_id = u.id AND c.amount < 0)                                                        AS credits_used,
        GREATEST(
          (SELECT max(p.completed_at) FROM pathway_step_progress p WHERE p.user_id = u.id),
          (SELECT max(m.created_at)   FROM med_math_attempts m    WHERE m.user_id = u.id),
          (SELECT max(q.created_at)   FROM mini_quiz_scores q     WHERE q.user_id = u.id),
          (SELECT max(n.created_at)   FROM nclex_generated_questions n WHERE n.user_id = u.id),
          (SELECT max(f.created_at)   FROM files f                WHERE f.user_id = u.id),
          (SELECT max(c.created_at)   FROM credit_transactions c  WHERE c.user_id = u.id)
        ) AS last_active
      FROM users u
      LEFT JOIN stripe.subscriptions s ON s.id = u.stripe_subscription_id
      ORDER BY last_active DESC NULLS LAST, u.created_at DESC
      LIMIT 500
      `);
    } catch {
      // Keep the activity directory usable before the optional Stripe mirror
      // exists; billing-aware classification is applied when it is available.
      result = await db.execute(sql`
        SELECT
          u.id,
          u.email,
          u.stripe_subscription_id,
          NULL AS stripe_plan,
          NULL AS sub_status,
          count(*) OVER()::int AS total_users,
          (SELECT count(*)::int FROM pathway_step_progress p WHERE p.user_id = u.id AND p.completed = true) AS pathway_steps,
          (SELECT count(*)::int FROM med_math_attempts m WHERE m.user_id = u.id)                            AS med_math_attempts,
          (SELECT count(*)::int FROM mini_quiz_scores q WHERE q.user_id = u.id)                             AS quiz_scores,
          (SELECT count(*)::int FROM files f WHERE f.user_id = u.id)                                        AS files_uploaded,
          (SELECT coalesce(sum(-c.amount), 0)::int FROM credit_transactions c
            WHERE c.user_id = u.id AND c.amount < 0)                                                        AS credits_used,
          GREATEST(
            (SELECT max(p.completed_at) FROM pathway_step_progress p WHERE p.user_id = u.id),
            (SELECT max(m.created_at)   FROM med_math_attempts m    WHERE m.user_id = u.id),
            (SELECT max(q.created_at)   FROM mini_quiz_scores q     WHERE q.user_id = u.id),
            (SELECT max(n.created_at)   FROM nclex_generated_questions n WHERE n.user_id = u.id),
            (SELECT max(f.created_at)   FROM files f                WHERE f.user_id = u.id),
            (SELECT max(c.created_at)   FROM credit_transactions c  WHERE c.user_id = u.id)
          ) AS last_active
        FROM users u
        ORDER BY last_active DESC NULLS LAST, u.created_at DESC
        LIMIT 500
      `);
    }
    const rows = (result as unknown as { rows: Record<string, unknown>[] }).rows;
    const usersOut = rows.map(r => {
      return {
        id: r["id"] as string,
        email: (r["email"] as string | null) ?? null,
        plan: directoryPlan(r, maxEmails),
        lastActive: (r["last_active"] as string | null) ?? null,
        pathwaySteps: (r["pathway_steps"] as number) ?? 0,
        medMathAttempts: (r["med_math_attempts"] as number) ?? 0,
        quizScores: (r["quiz_scores"] as number) ?? 0,
        filesUploaded: (r["files_uploaded"] as number) ?? 0,
        creditsUsed: (r["credits_used"] as number) ?? 0,
      };
    });
    const total = rows[0]?.["total_users"] as number ?? usersOut.length;
    res.json({
      users: usersOut,
      total,
      returned: usersOut.length,
      limit: ADMIN_DIRECTORY_LIMIT,
      isCapped: total > usersOut.length,
      sync: getClerkDirectorySyncHealth(),
    });
  } catch (err: any) {
    logger.error({ err: err?.message }, "admin/user-activity error");
    res.status(500).json({ error: err?.message ?? "Unexpected error" });
  }
});

/**
 * GET /admin/user-activity/:userId
 *
 * Reverse-chronological activity timeline for one user, merged across all
 * activity tables via UNION ALL and normalised to { type, timestamp, label,
 * detail }. Limited to the 200 most recent events.
 */
router.get("/admin/user-activity/:userId", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const { userId } = req.params;
  try {
    const result = await db.execute(sql`
      SELECT type, ts, label, detail FROM (
        SELECT 'pathway_step' AS type, p.completed_at AS ts,
               'Completed pathway step' AS label,
               coalesce(pw.title, '') AS detail
          FROM pathway_step_progress p
          LEFT JOIN pathways pw ON pw.id = p.pathway_id
         WHERE p.user_id = ${userId} AND p.completed = true AND p.completed_at IS NOT NULL
        UNION ALL
        SELECT 'med_math', m.created_at,
               'Med math attempt',
               CASE WHEN m.is_correct THEN 'correct' ELSE 'incorrect' END
          FROM med_math_attempts m WHERE m.user_id = ${userId}
        UNION ALL
        SELECT 'mini_quiz', q.created_at,
               'Mini quiz',
               q.score::text || '/' || q.total::text
          FROM mini_quiz_scores q WHERE q.user_id = ${userId}
        UNION ALL
        SELECT 'nclex_generation', n.created_at,
               'Generated NCLEX question', ''
          FROM nclex_generated_questions n WHERE n.user_id = ${userId}
        UNION ALL
        SELECT 'file_upload', f.created_at,
               'Uploaded file', f.name
          FROM files f WHERE f.user_id = ${userId}
        UNION ALL
        SELECT 'credit_spend', c.created_at,
               'Used ' || replace(coalesce(c.action, 'credits'), '_', ' '),
               '−' || abs(c.amount)::text || ' credits'
          FROM credit_transactions c WHERE c.user_id = ${userId} AND c.amount < 0
      ) e
      ORDER BY ts DESC NULLS LAST
      LIMIT 200
    `);
    const rows = (result as unknown as { rows: { type: string; ts: string; label: string; detail: string }[] }).rows;
    res.json({
      events: rows.map(r => ({
        type: r.type,
        timestamp: r.ts,
        label: r.label,
        detail: r.detail || null,
      })),
    });
  } catch (err: any) {
    logger.error({ err: err?.message, userId }, "admin/user-activity/:userId error");
    res.status(500).json({ error: err?.message ?? "Unexpected error" });
  }
});

router.post("/admin/sync-user-plan", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const { email } = req.body ?? {};
  if (!email || typeof email !== "string") {
    res.status(400).json({ error: "email is required" });
    return;
  }

  try {
    // 1. Look up the user row by email
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

    if (!user) {
      res.status(404).json({ error: `No user found with email: ${email}` });
      return;
    }

    const stripe = await getUncachableStripeClient();

      let stripeSub: Awaited<ReturnType<Awaited<ReturnType<typeof getUncachableStripeClient>>["subscriptions"]["retrieve"]>>;
    let recovered = false;

    if (!user.stripeSubscriptionId) {
      // Fallback: attempt to find an active subscription via the customer ID
      if (!user.stripeCustomerId) {
        res.status(422).json({
          error: `User ${email} has neither a Stripe subscription ID nor a Stripe customer ID on record`,
        });
        return;
      }

      // Fetch all non-canceled subscriptions and filter locally so that
      // trialing subscriptions are included (Stripe's status:"active" filter
      // excludes trialing, but this endpoint and getPlanName() both treat
      // trialing as entitled).
      const list = await stripe.subscriptions.list({
        customer: user.stripeCustomerId,
        limit: 10,
        expand: ["data.items.data.price"],
      });

      const foundSub = list.data.find(s => ACTIVE_STATUSES.has(s.status));
      if (!foundSub) {
        res.status(422).json({
          error: `No active or trialing Stripe subscription found for customer ${user.stripeCustomerId}`,
        });
        return;
      }
      stripeSub = foundSub as typeof stripeSub;
      recovered = true;
      logger.info(
        { userId: user.id, email, subscriptionId: foundSub.id, customerId: user.stripeCustomerId },
        "admin/sync-user-plan: recovered subscription ID via customer lookup",
      );
    } else {
      // 2. Retrieve the subscription from Stripe and validate its status
      stripeSub = await stripe.subscriptions.retrieve(
        user.stripeSubscriptionId,
        { expand: ["items.data.price"] },
      );
    }

    if (!ACTIVE_STATUSES.has(stripeSub.status)) {
      res.status(422).json({
        error: `Subscription ${stripeSub.id} has status "${stripeSub.status}" — only active or trialing subscriptions qualify for a plan sync`,
      });
      return;
    }

    // 3. Derive the plan name from the subscription's price IDs
    let planName: string | null = null;
    for (const item of stripeSub.items.data) {
      const pid = typeof item.price === "object" ? item.price.id : item.price;
      const derived = pid ? getPlanNameFromPriceId(pid) : null;
      if (derived) {
        planName = derived;
        break;
      }
    }

    if (!planName) {
      res.status(422).json({
        error: `Could not derive a plan name from subscription ${stripeSub.id} price IDs`,
      });
      return;
    }

    // Repair the local Stripe pointers and mirror before changing Clerk. The
    // local mirror is what /auth/me and server-side feature gates read, so a
    // successful Clerk update by itself is not a completed plan sync.
    try {
      const stripeCustomerId = typeof stripeSub.customer === "string"
        ? stripeSub.customer
        : user.stripeCustomerId;
      if (!stripeCustomerId) {
        throw new Error(`subscription ${stripeSub.id} has no Stripe customer ID`);
      }

      await storage.updateUserStripeInfo(user.id, {
        stripeCustomerId,
        stripeSubscriptionId: stripeSub.id,
      });

      const persistedUser = await storage.getUser(user.id);
      if (
        !persistedUser
        || persistedUser.stripeCustomerId !== stripeCustomerId
        || persistedUser.stripeSubscriptionId !== stripeSub.id
      ) {
        throw new Error("persisted Stripe customer/subscription pointers did not match the active subscription");
      }

      await storage.upsertSubscription(
        stripeSub.id,
        stripeSub as unknown as Record<string, unknown>,
        planName,
      );

      const persistedSubscription = await storage.getSubscription(stripeSub.id);
      const persistedMetadata = (persistedSubscription?.metadata ?? {}) as Record<string, unknown>;
      if (
        !persistedSubscription
        || persistedSubscription.id !== stripeSub.id
        || persistedSubscription.customer !== stripeCustomerId
        || !ACTIVE_STATUSES.has(String(persistedSubscription.status))
        || persistedMetadata.planName !== planName
      ) {
        throw new Error("persisted Stripe subscription mirror did not match the active subscription");
      }
    } catch (repairErr: any) {
      logger.error(
        { err: repairErr?.message, subscriptionId: stripeSub.id, userId: user.id },
        "admin/sync-user-plan: required local Stripe repair failed",
      );
      res.status(502).json({
        error: "Plan sync could not complete because the local Stripe billing records could not be repaired. Retry the sync.",
      });
      return;
    }

    // Sync Clerk only after the local state required by /auth/me is verified.
    await syncClerkPlanStrict(user.id, planName);

    // Recover only verified paid subscription invoices. The invoice ID is the
    // idempotency boundary, so this repairs missed renewals without granting
    // an arbitrary user-level allotment.
    let creditsGranted = 0;
    const invoiceResults: Array<{
      invoiceId: string;
      status: "processed" | "already_processed";
    }> = [];
    try {
      let startingAfter: string | undefined;
      let hasMore = true;
      while (hasMore) {
        const page = await stripe.invoices.list({
          subscription: stripeSub.id,
          status: "paid",
          limit: 100,
          ...(startingAfter ? { starting_after: startingAfter } : {}),
        });
        for (const invoice of page.data) {
          if (!invoice.id || invoice.subscription !== stripeSub.id) continue;
          const outcome = await WebhookHandlers.reconcileInvoiceCredit({
            eventId: `admin:${invoice.id}`,
            customerId: typeof invoice.customer === "string"
              ? invoice.customer
              : (user.stripeCustomerId ?? ""),
            subscriptionId: stripeSub.id,
            invoiceId: invoice.id,
            amountPaid: invoice.amount_paid ?? 0,
          });
          if (outcome.outcome === "granted") {
            creditsGranted += outcome.creditsGranted ?? getPaidAllotmentForPlan(planName);
            invoiceResults.push({ invoiceId: invoice.id, status: "processed" });
          } else if (outcome.outcome === "already_granted") {
            invoiceResults.push({ invoiceId: invoice.id, status: "already_processed" });
          }
        }
        hasMore = page.has_more;
        startingAfter = page.data.at(-1)?.id;
        if (page.data.length === 0) hasMore = false;
      }
      logger.info(
        { userId: user.id, email, planName, creditsGranted, invoiceCount: invoiceResults.length },
        "admin/sync-user-plan: invoice credits reconciled",
      );
    } catch (creditErr: any) {
      logger.error(
        { err: creditErr?.message, userId: user.id, email, planName },
        "admin/sync-user-plan: credit grant step failed — sync requires retry",
      );
      res.status(502).json({
        error: "Plan sync could not complete because the credit allotment could not be applied. Retry the sync.",
      });
      return;
    }

    // Clear any pending sync-failure flag now that Clerk has accepted the update.
    try {
      await db.update(users).set({ clerkSyncFailedAt: null }).where(eq(users.id, user.id));
    } catch (clearErr: any) {
      logger.warn({ err: clearErr?.message, userId: user.id }, "admin/sync-user-plan: failed to clear clerkSyncFailedAt (non-fatal)");
    }

    logger.info({ userId: user.id, email, plan: planName, recovered }, "admin/sync-user-plan: plan synced");

    const response: Record<string, unknown> = {
      userId: user.id,
      email: user.email,
      plan: planName,
      subscriptionId: stripeSub.id,
      creditsGranted,
      invoiceResults,
      localMirrorVerified: true,
    };
    if (recovered) response.recovered = true;

    res.json(response);
  } catch (err: any) {
    logger.error({ err: err?.message, email }, "admin/sync-user-plan error");
    res.status(500).json({ error: err?.message ?? "Unexpected error" });
  }
});

/**
 * POST /admin/bulk-sync-plans
 *
 * Re-syncs the Clerk plan and restores missing paid credits for every user
 * who has an active or trialing Stripe subscription on record. Designed to
 * recover all accounts affected by a webhook gap in a single admin pass.
 *
 * Response shape:
 *   {
 *     processed: number,       // users attempted
 *     synced: number,          // successfully synced
 *     skipped: number,         // inactive / no matching plan
 *     failed: number,          // unexpected errors per user
 *     results: Array<{
 *       userId: string,
 *       email: string | null,
 *       subscriptionId: string,
 *       plan: string,
 *       creditsGranted: number,
 *       invoiceResults: Array<{ invoiceId: string, status: "processed" | "already_processed" }>,
 *       status: "synced" | "skipped" | "failed",
 *       reason?: string,
 *     }>
 *   }
 */
router.post("/admin/bulk-sync-plans", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  try {
    const stripe = await getUncachableStripeClient();

    // Fetch all users who have a Stripe subscription ID recorded in our DB.
    const usersWithSub = await db
      .select()
      .from(users)
      .where(isNotNull(users.stripeSubscriptionId));

    logger.info(
      { count: usersWithSub.length },
      "admin/bulk-sync-plans: starting bulk re-sync",
    );

    type UserResult = {
      userId: string;
      email: string | null;
      subscriptionId: string;
      plan: string;
      creditsGranted: number;
      invoiceResults: Array<{ invoiceId: string; status: "processed" | "already_processed" }>;
      status: "synced" | "skipped" | "failed";
      reason?: string;
    };

    const results: UserResult[] = [];
    let syncedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const user of usersWithSub) {
      const subId = user.stripeSubscriptionId!;
      try {
        // Retrieve the subscription with price expansion so we can derive plan name
        const stripeSub = await stripe.subscriptions.retrieve(subId, {
          expand: ["items.data.price"],
        });

        // Skip subscriptions that aren't entitled
        if (!ACTIVE_STATUSES.has(stripeSub.status)) {
          results.push({
            userId: user.id,
            email: user.email ?? null,
            subscriptionId: subId,
            plan: "",
            creditsGranted: 0,
            invoiceResults: [],
            status: "skipped",
            reason: `subscription status is "${stripeSub.status}"`,
          });
          skippedCount++;
          continue;
        }

        // Derive plan name from price IDs
        let planName: string | null = null;
        for (const item of stripeSub.items.data) {
          const pid = typeof item.price === "object" ? item.price.id : item.price;
          const derived = pid ? getPlanNameFromPriceId(pid) : null;
          if (derived) {
            planName = derived;
            break;
          }
        }

        if (!planName) {
          results.push({
            userId: user.id,
            email: user.email ?? null,
            subscriptionId: subId,
            plan: "",
            creditsGranted: 0,
            invoiceResults: [],
            status: "skipped",
            reason: `could not derive plan name from subscription price IDs`,
          });
          skippedCount++;
          continue;
        }

        // Sync Clerk metadata
        await syncClerkPlanStrict(user.id, planName);

        // Repair local DB subscription row (non-fatal)
        try {
          await storage.upsertSubscription(
            stripeSub.id,
            stripeSub as unknown as Record<string, unknown>,
            planName,
          );
        } catch (repairErr: any) {
          logger.warn(
            { err: repairErr?.message, subscriptionId: stripeSub.id, userId: user.id },
            "admin/bulk-sync-plans: DB repair step failed — Clerk metadata was still updated",
          );
        }

        // Reconcile paid invoices only; never create a credit grant without an
        // invoice ID, even during a bulk repair.
        let creditsGranted = 0;
        const invoiceResults: UserResult["invoiceResults"] = [];
        let creditError: string | undefined;
        try {
          let startingAfter: string | undefined;
          let hasMore = true;
          while (hasMore) {
            const page = await stripe.invoices.list({
              subscription: subId,
              status: "paid",
              limit: 100,
              ...(startingAfter ? { starting_after: startingAfter } : {}),
            });
            for (const invoice of page.data) {
              if (!invoice.id || invoice.subscription !== subId) continue;
              const outcome = await WebhookHandlers.reconcileInvoiceCredit({
                eventId: `bulk-admin:${invoice.id}`,
                customerId: typeof invoice.customer === "string"
                  ? invoice.customer
                  : (user.stripeCustomerId ?? ""),
                subscriptionId: subId,
                invoiceId: invoice.id,
                amountPaid: invoice.amount_paid ?? 0,
              });
              if (outcome.outcome === "granted") {
                creditsGranted += outcome.creditsGranted ?? getPaidAllotmentForPlan(planName);
                invoiceResults.push({ invoiceId: invoice.id, status: "processed" });
              } else if (outcome.outcome === "already_granted") {
                invoiceResults.push({ invoiceId: invoice.id, status: "already_processed" });
              }
            }
            hasMore = page.has_more;
            startingAfter = page.data.at(-1)?.id;
            if (page.data.length === 0) hasMore = false;
          }
        } catch (creditErr: any) {
          creditError = creditErr?.message ?? "Invoice credit reconciliation failed";
          logger.warn(
            { err: creditErr?.message, userId: user.id, planName },
            "admin/bulk-sync-plans: credit grant step failed — plan sync still recorded",
          );
        }

        logger.info(
          { userId: user.id, email: user.email, planName, creditsGranted },
          "admin/bulk-sync-plans: user synced",
        );

        results.push({
          userId: user.id,
          email: user.email ?? null,
          subscriptionId: stripeSub.id,
          plan: planName,
          creditsGranted,
          invoiceResults,
          status: creditError ? "failed" : "synced",
          ...(creditError ? { reason: creditError } : {}),
        });
        if (creditError) failedCount++;
        else syncedCount++;
      } catch (userErr: any) {
        logger.error(
          { err: userErr?.message, userId: user.id, email: user.email, subscriptionId: subId },
          "admin/bulk-sync-plans: unexpected error processing user",
        );
        results.push({
          userId: user.id,
          email: user.email ?? null,
          subscriptionId: subId,
          plan: "",
          creditsGranted: 0,
          status: "failed",
          reason: userErr?.message ?? "Unexpected error",
        });
        failedCount++;
      }
    }

    logger.info(
      { processed: usersWithSub.length, synced: syncedCount, skipped: skippedCount, failed: failedCount },
      "admin/bulk-sync-plans: bulk re-sync complete",
    );

    res.json({
      processed: usersWithSub.length,
      synced: syncedCount,
      skipped: skippedCount,
      failed: failedCount,
      results,
    });
  } catch (err: any) {
    logger.error({ err: err?.message }, "admin/bulk-sync-plans error");
    res.status(500).json({ error: err?.message ?? "Unexpected error" });
  }
});

/**
 * POST /admin/fix-clerk-sync-failure
 *
 * Cancellation-safe remediation for users listed in GET /admin/clerk-sync-failures.
 * Derives the user's current plan directly from the DB subscription row (or
 * defaults to "free" when no active subscription exists) and pushes it into Clerk.
 * Clears clerkSyncFailedAt only after Clerk accepts the update so the flag
 * remains visible if the retry also fails.
 */
router.post("/admin/fix-clerk-sync-failure", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const { userId } = req.body ?? {};
  if (!userId || typeof userId !== "string") {
    res.status(400).json({ error: "userId is required" });
    return;
  }

  try {
    // Look up the user
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user) {
      res.status(404).json({ error: `No user found with id: ${userId}` });
      return;
    }

    // Derive the current plan from Stripe if a subscription ID is on record.
    // If Stripe lookup throws a transient error we must NOT default to "free" —
    // that would silently revoke access for an active subscriber. Preserve the
    // failure flag and surface the error instead.
    let planName = "free";
    if (user.stripeSubscriptionId) {
      let stripeSub: Awaited<ReturnType<Awaited<ReturnType<typeof getUncachableStripeClient>>["subscriptions"]["retrieve"]>>;
      try {
    const stripe = await getUncachableStripeClient();
        stripeSub = await stripe.subscriptions.retrieve(
          user.stripeSubscriptionId,
          { expand: ["items.data.price"] },
        );
      } catch (stripeErr: any) {
        // Transient Stripe error — bail without touching Clerk or clearing the flag
        // so the admin dashboard continues to show this user as needing attention.
        logger.warn(
          { err: stripeErr?.message, subscriptionId: user.stripeSubscriptionId },
          "admin/fix-clerk-sync-failure: Stripe lookup failed — flag preserved, try again later",
        );
        res.status(502).json({
          error: `Could not reach Stripe to verify subscription status: ${stripeErr?.message ?? "unknown error"}. The sync-failure flag has been preserved — retry when Stripe is available.`,
        });
        return;
      }

      if (ACTIVE_STATUSES.has(stripeSub.status)) {
        for (const item of stripeSub.items.data) {
          const pid = typeof item.price === "object" ? item.price.id : item.price;
          const derived = pid ? getPlanNameFromPriceId(pid) : null;
          if (derived) { planName = derived; break; }
        }
      }
      // Inactive/cancelled subscription → planName stays "free"
    }

    // Push to Clerk — strict (throws on failure so caller sees the error)
    await syncClerkPlanStrict(user.id, planName);

    // Clear the failure flag now that Clerk has accepted the update
    await db.update(users).set({ clerkSyncFailedAt: null }).where(eq(users.id, userId));

    logger.info(
      { userId, email: user.email, planName },
      "admin/fix-clerk-sync-failure: Clerk metadata repaired and flag cleared",
    );

    res.json({ userId, email: user.email, plan: planName });
  } catch (err: any) {
    logger.error({ err: err?.message, userId }, "admin/fix-clerk-sync-failure error");
    res.status(500).json({ error: err?.message ?? "Unexpected error" });
  }
});

/**
 * GET /admin/clerk-sync-failures
 *
 * Returns all users where Clerk metadata sync has permanently failed
 * (clerkSyncFailedAt IS NOT NULL). The admin can use /admin/sync-user-plan
 * to repair individual accounts.
 */
router.get("/admin/clerk-sync-failures", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    const failedUsers = await db
      .select({
        id: users.id,
        email: users.email,
        stripeSubscriptionId: users.stripeSubscriptionId,
        clerkSyncFailedAt: users.clerkSyncFailedAt,
      })
      .from(users)
      .where(isNotNull(users.clerkSyncFailedAt))
      .orderBy(users.clerkSyncFailedAt);

    res.json({ failures: failedUsers, total: failedUsers.length });
  } catch (err: any) {
    logger.error({ err: err?.message }, "admin/clerk-sync-failures error");
    res.status(500).json({ error: err?.message ?? "Unexpected error" });
  }
});

/**
 * POST /admin/backfill-invoice-credits
 *
 * Re-processes missed invoice.payment_succeeded Stripe events since a given
 * cutoff timestamp. Safe to call multiple times — idempotency is enforced by
 * the invoice_credit_grants table (PRIMARY KEY on invoice_id): only the first
 * call that wins the INSERT for a given invoice actually grants credits.
 *
 * Body params:
 *   sinceTimestamp?: number   Unix timestamp (seconds). Defaults to Aug 14 2026 00:00 UTC.
 *   dryRun?:        boolean   If true, report which invoices would be re-processed without
 *                             actually granting credits.
 *
 * Response shape:
 *   {
 *     scanned:          number,
 *     processed:        number,
 *     alreadyProcessed: number,
 *     failed:           number,
 *     dryRun:           boolean,
 *     results: Array<{
 *       eventId:    string,
 *       invoiceId:  string,
 *       customerId: string,
 *       status: "processed" | "already_processed" | "failed" | "dry_run",
 *       reason?: string,
 *     }>
 *   }
 */

/** Aug 14 2026 00:00:00 UTC — start of the window where deliveries failed. */
const DEFAULT_CUTOFF = 1786665600;

type BackfillResult = {
  eventId: string;
  invoiceId: string;
  customerId: string;
  status: "processed" | "already_processed" | "failed" | "skipped" | "dry_run";
  reason?: string;
};

router.post("/admin/backfill-invoice-credits", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const { sinceTimestamp = DEFAULT_CUTOFF, dryRun = false } = req.body ?? {};

  if (
    typeof sinceTimestamp !== "number"
    || !Number.isFinite(sinceTimestamp)
    || !Number.isInteger(sinceTimestamp)
    || sinceTimestamp < 0
  ) {
    res.status(400).json({ error: "sinceTimestamp must be a non-negative integer (Unix seconds)" });
    return;
  }

  if (typeof dryRun !== "boolean") {
    res.status(400).json({ error: "dryRun must be a boolean" });
    return;
  }

  try {
    const stripe = await getUncachableStripeClient();
    const results: BackfillResult[] = [];
    let scannedCount = 0;
    let processedCount = 0;
    let alreadyProcessedCount = 0;
    let failedCount = 0;
    let skippedCount = 0;

    // Paginate through all invoice.payment_succeeded events since the cutoff.
    let startingAfter: string | undefined;
    let hasMore = true;

    while (hasMore) {
      const page = await stripe.events.list({
        type: "invoice.payment_succeeded",
        created: { gte: sinceTimestamp },
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });

      for (const event of page.data) {
        scannedCount++;
        const invoice = event.data.object as {
          id: string;
          customer: string | null;
          subscription: string | null;
          amount_paid: number;
          created: number;
        };

        const invoiceId = invoice.id ?? "";
        const customerId = typeof invoice.customer === "string" ? invoice.customer : "";
        const subscriptionId = typeof invoice.subscription === "string" ? invoice.subscription : null;
        const amountPaid = typeof invoice.amount_paid === "number" ? invoice.amount_paid : 0;

        if (dryRun) {
          results.push({ eventId: event.id, invoiceId, customerId, status: "dry_run" });
          continue;
        }

        if (!customerId) {
          skippedCount++;
          results.push({
            eventId: event.id,
            invoiceId,
            customerId,
            status: "skipped",
            reason: "Invoice has no customer ID",
          });
          continue;
        }

        if (!subscriptionId) {
          skippedCount++;
          results.push({
            eventId: event.id,
            invoiceId,
            customerId,
            status: "skipped",
            reason: "Invoice has no subscription ID",
          });
          continue;
        }

        try {
          const user = await storage.getUserByStripeCustomerId(customerId);
          if (!user) {
            throw new Error(`No local user found for Stripe customer ${customerId}`);
          }

          const outcome = await WebhookHandlers._performCreditGrant(
            user.id,
            subscriptionId,
            invoiceId,
            amountPaid,
          );

          if (outcome.outcome === "granted") {
            processedCount++;
            results.push({ eventId: event.id, invoiceId, customerId, status: "processed" });
          } else if (outcome.outcome === "already_granted") {
            alreadyProcessedCount++;
            results.push({ eventId: event.id, invoiceId, customerId, status: "already_processed" });
          } else {
            skippedCount++;
            results.push({
              eventId: event.id,
              invoiceId,
              customerId,
              status: "skipped",
              reason: outcome.reason ?? "No subscription credits apply",
            });
          }

          logger.info(
            { eventId: event.id, invoiceId, customerId, outcome: outcome.outcome },
            "admin/backfill-invoice-credits: event re-processed",
          );
        } catch (eventErr: any) {
          failedCount++;
          results.push({
            eventId: event.id,
            invoiceId,
            customerId,
            status: "failed",
            reason: eventErr?.message ?? "Unexpected error",
          });
          logger.warn(
            { eventId: event.id, invoiceId, customerId, err: eventErr?.message },
            "admin/backfill-invoice-credits: event processing failed",
          );
        }
      }

      hasMore = page.has_more;
      if (page.data.length > 0) {
        startingAfter = page.data[page.data.length - 1].id;
      } else {
        hasMore = false;
      }
    }

    logger.info(
      {
        scanned: scannedCount,
        processed: processedCount,
        alreadyProcessed: alreadyProcessedCount,
        failed: failedCount,
        skipped: skippedCount,
        dryRun,
      },
      "admin/backfill-invoice-credits: backfill complete",
    );

    res.json({
      scanned: scannedCount,
      processed: processedCount,
      alreadyProcessed: alreadyProcessedCount,
      failed: failedCount,
      skipped: skippedCount,
      dryRun,
      results,
    });
  } catch (err: any) {
    logger.error({ err: err?.message }, "admin/backfill-invoice-credits error");
    res.status(500).json({ error: err?.message ?? "Unexpected error" });
  }
});

export default router;
