import { pool } from "@workspace/db";
import { logger } from "./logger";

type Queryable = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }>;
};

export type RecoveryCandidate = {
  userId: string;
  email: string;
  createdAt: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  rowCounts: Record<string, number>;
  linkedTo: string | null;
};

export type RecoveryConflict = {
  candidateUserId: string;
  table: string;
  count?: number;
  rule: string;
};

export type AccountRecoveryReport = {
  version: 1;
  environmentOrigin: "development" | "production" | "test";
  canonicalUserId: string;
  verifiedEmail: string;
  generatedAt: string;
  candidates: RecoveryCandidate[];
  conflicts: RecoveryConflict[];
  safeToRecover: boolean;
  rules: {
    canonicalWins: string[];
    additive: string[];
    billing: string;
  };
};

export type RecoveryResult = {
  report: AccountRecoveryReport;
  reassigned: Record<string, number>;
  skippedConflicts: Record<string, number>;
};

export type IdentityMismatch = {
  status: "recovery_required";
  candidateUserIds: string[];
  candidateCount: number;
};

const COUNT_QUERIES: Array<[string, string]> = [
  ["pathways", "SELECT count(*)::int AS count FROM pathways WHERE user_id = $1"],
  ["pathwayProgress", "SELECT count(*)::int AS count FROM pathway_step_progress WHERE user_id = $1"],
  ["reviewItems", "SELECT count(*)::int AS count FROM review_items WHERE user_id = $1"],
  ["files", "SELECT count(*)::int AS count FROM files WHERE user_id = $1"],
  ["savedItems", "SELECT count(*)::int AS count FROM saved_items WHERE user_id = $1"],
  ["streaks", "SELECT count(*)::int AS count FROM user_streaks WHERE user_id = $1"],
  ["preferences", "SELECT count(*)::int AS count FROM user_preferences WHERE user_id = $1"],
  ["miniQuizScores", "SELECT count(*)::int AS count FROM mini_quiz_scores WHERE user_id = $1"],
  ["nclexQuestions", "SELECT count(*)::int AS count FROM nclex_generated_questions WHERE user_id = $1"],
  ["nclexGenerations", "SELECT count(*)::int AS count FROM nclex_file_generations WHERE user_id = $1"],
  ["medMathAttempts", "SELECT count(*)::int AS count FROM med_math_attempts WHERE user_id = $1"],
  ["medMathProgress", "SELECT count(*)::int AS count FROM med_math_progress WHERE user_id = $1"],
  ["pathwayGenerations", "SELECT count(*)::int AS count FROM pathway_generations WHERE user_id = $1"],
  ["creditTransactions", "SELECT count(*)::int AS count FROM credit_transactions WHERE user_id = $1"],
  ["featureEntitlements", "SELECT count(*)::int AS count FROM feature_entitlements WHERE user_id = $1"],
  ["invoiceCreditGrants", "SELECT count(*)::int AS count FROM invoice_credit_grants WHERE user_id = $1"],
  ["affiliateProfiles", "SELECT count(*)::int AS count FROM affiliates WHERE user_id = $1"],
  ["referralCommissions", "SELECT count(*)::int AS count FROM referral_commissions WHERE referred_user_id = $1"],
];

const UNIQUE_CONFLICT_QUERIES: Array<[string, string, string]> = [
  [
    "pathwayProgress",
    `SELECT count(*)::int AS count
       FROM pathway_step_progress legacy
       JOIN pathway_step_progress current
         ON current.user_id = $2
        AND current.pathway_id = legacy.pathway_id
        AND current.step_id = legacy.step_id
      WHERE legacy.user_id = $1`,
    "Canonical progress is kept; completion/correctness is merged deterministically.",
  ],
  [
    "reviewItems",
    `SELECT count(*)::int AS count
       FROM review_items legacy
       JOIN review_items current
         ON current.user_id = $2
        AND current.kind = legacy.kind
        AND current.ref_id = legacy.ref_id
      WHERE legacy.user_id = $1`,
    "Canonical review item is kept and the strongest SRS state is merged.",
  ],
  [
    "miniQuizScores",
    `SELECT count(*)::int AS count
       FROM mini_quiz_scores legacy
       JOIN mini_quiz_scores current
         ON current.user_id = $2 AND current.date = legacy.date
      WHERE legacy.user_id = $1`,
    "Canonical score row is kept and the best score is retained.",
  ],
  [
    "medMathProgress",
    `SELECT count(*)::int AS count
       FROM med_math_progress legacy
       JOIN med_math_progress current
         ON current.user_id = $2 AND current.category = legacy.category
      WHERE legacy.user_id = $1`,
    "Progress counters are added once, then the legacy row is removed.",
  ],
  [
    "savedItems",
    `SELECT count(*)::int AS count
       FROM saved_items legacy
       JOIN saved_items current
         ON current.user_id = $2 AND current.kind = legacy.kind AND current.title = legacy.title
      WHERE legacy.user_id = $1`,
    "Canonical saved item is kept to avoid duplicating a library entry.",
  ],
  [
    "featureEntitlements",
    `SELECT count(*)::int AS count
       FROM feature_entitlements legacy
       JOIN feature_entitlements current
         ON current.user_id = $2 AND current.feature_key = legacy.feature_key
      WHERE legacy.user_id = $1`,
    "Canonical entitlement is kept; an entitlement is never granted twice.",
  ],
];

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function environmentOrigin(): AccountRecoveryReport["environmentOrigin"] {
  if (process.env.NODE_ENV === "test") return "test";
  return process.env.NODE_ENV === "production" ? "production" : "development";
}

async function ensureRecoveryTables(database: Queryable = pool): Promise<void> {
  await database.query(`
    CREATE TABLE IF NOT EXISTS identity_recovery_runs (
      id text PRIMARY KEY,
      canonical_user_id text NOT NULL,
      verified_email text NOT NULL,
      status text NOT NULL DEFAULT 'preview',
      dry_run boolean NOT NULL DEFAULT true,
      report jsonb NOT NULL,
      actor_user_id text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      completed_at timestamptz
    );
    CREATE INDEX IF NOT EXISTS identity_recovery_runs_canonical_idx
      ON identity_recovery_runs (canonical_user_id, created_at);
    CREATE TABLE IF NOT EXISTS account_identity_links (
      legacy_user_id text PRIMARY KEY,
      canonical_user_id text NOT NULL,
      verified_email text NOT NULL,
      linked_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS account_identity_links_canonical_idx
      ON account_identity_links (canonical_user_id);
  `);
}

/** Lightweight login check. It never reassigns rows and fails closed when the
 * optional recovery audit tables are unavailable during a cold start. */
export async function findIdentityMismatch(
  canonicalUserId: string,
  verifiedEmail: string,
  database: Queryable = pool,
): Promise<IdentityMismatch | null> {
  const email = normalizeEmail(verifiedEmail);
  if (!email) return null;
  try {
    const result = await database.query(
      `SELECT u.id
         FROM users u
         LEFT JOIN account_identity_links l ON l.legacy_user_id = u.id
        WHERE lower(trim(u.email)) = $1
          AND u.id <> $2
          AND l.legacy_user_id IS NULL
        ORDER BY u.created_at ASC NULLS FIRST, u.id ASC`,
      [email, canonicalUserId],
    );
    if (result.rows.length === 0) return null;
    return {
      status: "recovery_required",
      candidateUserIds: result.rows.map((row) => String(row.id)),
      candidateCount: result.rows.length,
    };
  } catch {
    return null;
  }
}

async function countRows(database: Queryable, query: string, userId: string): Promise<number> {
  const result = await database.query(query, [userId]);
  return Number(result.rows[0]?.count ?? 0);
}

/**
 * Builds the dry-run inventory. It only reads rows and never mutates account
 * ownership. Candidates are local directory rows with the same verified email;
 * Clerk IDs are never guessed from a username or an unverified address.
 */
export async function buildAccountRecoveryReport(
  canonicalUserId: string,
  verifiedEmail: string,
  database: Queryable = pool,
): Promise<AccountRecoveryReport> {
  const email = normalizeEmail(verifiedEmail);
  if (!email || !canonicalUserId) throw new Error("A canonical Clerk ID and verified email are required");

  await ensureRecoveryTables(database);
  const canonicalResult = await database.query(
    "SELECT id, email, stripe_customer_id, stripe_subscription_id FROM users WHERE id = $1",
    [canonicalUserId],
  );
  const canonicalRow = canonicalResult.rows[0];
  if (!canonicalRow) throw new Error("The current Clerk identity is not present in the local user directory");
  const canonicalStripeCustomerId = canonicalRow.stripe_customer_id ?? null;
  const canonicalStripeSubscriptionId = canonicalRow.stripe_subscription_id ?? null;
  const candidateResult = await database.query(
    `SELECT u.id, u.email, u.created_at, u.stripe_customer_id, u.stripe_subscription_id,
            l.canonical_user_id AS linked_to
       FROM users u
       LEFT JOIN account_identity_links l ON l.legacy_user_id = u.id
      WHERE lower(trim(u.email)) = $1 AND u.id <> $2
      ORDER BY u.created_at ASC NULLS FIRST, u.id ASC`,
    [email, canonicalUserId],
  );

  const candidates: RecoveryCandidate[] = [];
  const conflicts: RecoveryConflict[] = [];
  for (const row of candidateResult.rows) {
    const candidate: RecoveryCandidate = {
      userId: row.id,
      email: normalizeEmail(String(row.email ?? "")),
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
      stripeCustomerId: row.stripe_customer_id ?? null,
      stripeSubscriptionId: row.stripe_subscription_id ?? null,
      rowCounts: {},
      linkedTo: row.linked_to ?? null,
    };
    for (const [name, query] of COUNT_QUERIES) {
      candidate.rowCounts[name] = await countRows(database, query, candidate.userId);
    }
    if (candidate.linkedTo && candidate.linkedTo !== canonicalUserId) {
      conflicts.push({
        candidateUserId: candidate.userId,
        table: "account_identity_links",
        rule: "A legacy Clerk ID already belongs to another canonical account.",
      });
    }
    if (candidate.stripeCustomerId && canonicalStripeCustomerId && candidate.stripeCustomerId !== canonicalStripeCustomerId) {
      conflicts.push({
        candidateUserId: candidate.userId,
        table: "users",
        rule: "Distinct Stripe customer IDs require manual billing review; no billing data is reassigned.",
      });
    }
    if (
      candidate.stripeSubscriptionId &&
      canonicalStripeSubscriptionId &&
      candidate.stripeSubscriptionId !== canonicalStripeSubscriptionId
    ) {
      conflicts.push({
        candidateUserId: candidate.userId,
        table: "users",
        rule: "Distinct Stripe subscription IDs require manual billing review; no billing data is reassigned.",
      });
    }
    for (const [table, query, rule] of UNIQUE_CONFLICT_QUERIES) {
      const result = await database.query(query, [candidate.userId, canonicalUserId]);
      const count = Number(result.rows[0]?.count ?? 0);
      if (count > 0) conflicts.push({ candidateUserId: candidate.userId, table, count, rule });
    }
    candidates.push(candidate);
  }

  const report: AccountRecoveryReport = {
    version: 1,
    environmentOrigin: environmentOrigin(),
    canonicalUserId,
    verifiedEmail: email,
    generatedAt: new Date().toISOString(),
    candidates,
    conflicts,
    safeToRecover: conflicts.every((conflict) => !(
      conflict.table === "account_identity_links" ||
      conflict.table === "users"
    )),
    rules: {
      canonicalWins: [
        "Existing canonical user and Stripe relationship are preserved.",
        "Pathway, file, generated-question, and generation-job IDs are moved without changing content or disk paths.",
        "Existing progress/review/mini-quiz rows remain addressable; deterministic merges prevent unique-key collisions.",
      ],
      additive: [
        "Med-math attempts and progress counters are combined once.",
        "Non-duplicate credit ledger entries and balances are combined once.",
      ],
      billing: "Different Stripe customer or subscription IDs fail closed. A missing canonical relationship may inherit one legacy relationship only when there is exactly one non-conflicting source.",
    },
  };
  return report;
}

async function mergeProgress(database: Queryable, canonical: string, legacy: string): Promise<number> {
  const merged = await database.query(
    `UPDATE pathway_step_progress current
        SET completed = current.completed OR legacy.completed,
            correct = COALESCE(current.correct, legacy.correct),
            completed_at = GREATEST(current.completed_at, legacy.completed_at)
       FROM pathway_step_progress legacy
      WHERE current.user_id = $1 AND legacy.user_id = $2
        AND current.pathway_id = legacy.pathway_id
        AND current.step_id = legacy.step_id`,
    [canonical, legacy],
  );
  const deleted = await database.query(
    `DELETE FROM pathway_step_progress legacy
      WHERE legacy.user_id = $1
        AND EXISTS (
          SELECT 1 FROM pathway_step_progress current
           WHERE current.user_id = $2
             AND current.pathway_id = legacy.pathway_id
             AND current.step_id = legacy.step_id
        )`,
    [legacy, canonical],
  );
  await database.query("UPDATE pathway_step_progress SET user_id = $1 WHERE user_id = $2", [canonical, legacy]);
  return Number(deleted.rowCount ?? 0) + Number(merged.rowCount ?? 0);
}

async function mergeReviewItems(database: Queryable, canonical: string, legacy: string): Promise<number> {
  const merged = await database.query(
    `UPDATE review_items current
        SET interval = GREATEST(current.interval, legacy.interval),
            ease_factor = GREATEST(current.ease_factor, legacy.ease_factor),
            repetitions = GREATEST(current.repetitions, legacy.repetitions),
            due_date = GREATEST(current.due_date, legacy.due_date),
            last_reviewed_at = GREATEST(current.last_reviewed_at, legacy.last_reviewed_at)
       FROM review_items legacy
      WHERE current.user_id = $1 AND legacy.user_id = $2
        AND current.kind = legacy.kind AND current.ref_id = legacy.ref_id`,
    [canonical, legacy],
  );
  const deleted = await database.query(
    `DELETE FROM review_items legacy
      WHERE legacy.user_id = $1
        AND EXISTS (SELECT 1 FROM review_items current
                    WHERE current.user_id = $2 AND current.kind = legacy.kind AND current.ref_id = legacy.ref_id)`,
    [legacy, canonical],
  );
  await database.query("UPDATE review_items SET user_id = $1 WHERE user_id = $2", [canonical, legacy]);
  return Number(deleted.rowCount ?? 0) + Number(merged.rowCount ?? 0);
}

async function mergeMiniQuiz(database: Queryable, canonical: string, legacy: string): Promise<number> {
  const merged = await database.query(
    `UPDATE mini_quiz_scores current
        SET score = GREATEST(current.score, legacy.score),
            total = GREATEST(current.total, legacy.total),
            updated_at = GREATEST(current.updated_at, legacy.updated_at)
       FROM mini_quiz_scores legacy
      WHERE current.user_id = $1 AND legacy.user_id = $2 AND current.date = legacy.date`,
    [canonical, legacy],
  );
  const deleted = await database.query(
    `DELETE FROM mini_quiz_scores legacy
      WHERE legacy.user_id = $1
        AND EXISTS (SELECT 1 FROM mini_quiz_scores current
                    WHERE current.user_id = $2 AND current.date = legacy.date)`,
    [legacy, canonical],
  );
  await database.query("UPDATE mini_quiz_scores SET user_id = $1 WHERE user_id = $2", [canonical, legacy]);
  return Number(deleted.rowCount ?? 0) + Number(merged.rowCount ?? 0);
}

async function mergeMedMathProgress(database: Queryable, canonical: string, legacy: string): Promise<number> {
  const merged = await database.query(
    `UPDATE med_math_progress current
        SET total_attempted = current.total_attempted + legacy.total_attempted,
            total_correct = current.total_correct + legacy.total_correct,
            last_attempted_at = GREATEST(current.last_attempted_at, legacy.last_attempted_at),
            updated_at = GREATEST(current.updated_at, legacy.updated_at)
       FROM med_math_progress legacy
      WHERE current.user_id = $1 AND legacy.user_id = $2 AND current.category = legacy.category`,
    [canonical, legacy],
  );
  const deleted = await database.query(
    `DELETE FROM med_math_progress legacy
      WHERE legacy.user_id = $1
        AND EXISTS (SELECT 1 FROM med_math_progress current
                    WHERE current.user_id = $2 AND current.category = legacy.category)`,
    [legacy, canonical],
  );
  await database.query("UPDATE med_math_progress SET user_id = $1 WHERE user_id = $2", [canonical, legacy]);
  return Number(deleted.rowCount ?? 0) + Number(merged.rowCount ?? 0);
}

async function mergeSingleRow(
  database: Queryable,
  table: "user_preferences" | "user_streaks",
  canonical: string,
  legacy: string,
): Promise<number> {
  const existing = await database.query(`SELECT 1 FROM ${table} WHERE user_id = $1`, [canonical]);
  if (existing.rows.length > 0) {
    await database.query(`DELETE FROM ${table} WHERE user_id = $1`, [legacy]);
    return 1;
  }
  const moved = await database.query(`UPDATE ${table} SET user_id = $1 WHERE user_id = $2`, [canonical, legacy]);
  return Number(moved.rowCount ?? 0);
}

async function mergeUniqueOwnerTable(
  database: Queryable,
  table: "saved_items" | "feature_entitlements",
  uniqueColumn: "kind" | "feature_key",
  canonical: string,
  legacy: string,
): Promise<number> {
  const deleted = await database.query(
    `DELETE FROM ${table} legacy
      WHERE legacy.user_id = $1
        AND EXISTS (
          SELECT 1 FROM ${table} current
           WHERE current.user_id = $2
             AND current.${uniqueColumn} = legacy.${uniqueColumn}
             ${table === "saved_items" ? "AND current.title = legacy.title" : ""}
        )`,
    [legacy, canonical],
  );
  const moved = await database.query(`UPDATE ${table} SET user_id = $1 WHERE user_id = $2`, [canonical, legacy]);
  return Number(deleted.rowCount ?? 0) + Number(moved.rowCount ?? 0);
}

async function mergeCredits(database: Queryable, canonical: string, legacy: string): Promise<Record<string, number>> {
  const duplicateRows = await database.query(
    `SELECT l.type, COALESCE(SUM(l.amount), 0)::int AS amount
       FROM credit_transactions l
      WHERE l.user_id = $1
        AND ((l.type IN ('initial_free', 'welcome_bonus') AND EXISTS
              (SELECT 1 FROM credit_transactions c WHERE c.user_id = $2 AND c.type = l.type))
          OR (l.type NOT IN ('initial_free', 'welcome_bonus') AND EXISTS
              (SELECT 1 FROM credit_transactions c
                WHERE c.user_id = $2 AND c.type = l.type
                  AND (
                    (l.metadata->>'invoiceId' IS NOT NULL AND c.metadata->>'invoiceId' = l.metadata->>'invoiceId')
                    OR (l.metadata->>'genId' IS NOT NULL AND c.metadata->>'genId' = l.metadata->>'genId')
                  ))))
      GROUP BY l.type`,
    [legacy, canonical],
  );
  const duplicateFree = Number(duplicateRows.rows.find((r) => r.type === "initial_free")?.amount ?? 0);
  const duplicatePaid = Number(duplicateRows.rows.find((r) => r.type === "welcome_bonus")?.amount ?? 0);
  const duplicateTx = await database.query(
    `DELETE FROM credit_transactions l
      WHERE l.user_id = $1
        AND ((l.type IN ('initial_free', 'welcome_bonus') AND EXISTS
              (SELECT 1 FROM credit_transactions c WHERE c.user_id = $2 AND c.type = l.type))
          OR (l.type NOT IN ('initial_free', 'welcome_bonus') AND EXISTS
              (SELECT 1 FROM credit_transactions c
                WHERE c.user_id = $2 AND c.type = l.type
                  AND (
                    (l.metadata->>'invoiceId' IS NOT NULL AND c.metadata->>'invoiceId' = l.metadata->>'invoiceId')
                    OR (l.metadata->>'genId' IS NOT NULL AND c.metadata->>'genId' = l.metadata->>'genId')
                  )))`,
    [legacy, canonical],
  );

  const current = await database.query("SELECT free_balance, paid_balance, grace_credits_used FROM user_credits WHERE user_id = $1", [canonical]);
  const old = await database.query("SELECT free_balance, paid_balance, grace_credits_used FROM user_credits WHERE user_id = $1", [legacy]);
  if (old.rows.length > 0) {
    const oldFree = Math.max(0, Number(old.rows[0].free_balance ?? 0) - duplicateFree);
    const oldPaid = Math.max(0, Number(old.rows[0].paid_balance ?? 0) - duplicatePaid);
    if (current.rows.length > 0) {
      await database.query(
        `UPDATE user_credits
            SET free_balance = free_balance + $1,
                paid_balance = paid_balance + $2,
                grace_credits_used = grace_credits_used + $3,
                updated_at = now()
          WHERE user_id = $4`,
        [oldFree, oldPaid, Number(old.rows[0].grace_credits_used ?? 0), canonical],
      );
      await database.query("DELETE FROM user_credits WHERE user_id = $1", [legacy]);
    } else {
      await database.query("UPDATE user_credits SET user_id = $1 WHERE user_id = $2", [canonical, legacy]);
    }
  }
  await database.query("UPDATE credit_transactions SET user_id = $1 WHERE user_id = $2", [canonical, legacy]);
  const invariant = await database.query(
    `SELECT
       COALESCE((SELECT free_balance FROM user_credits WHERE user_id = $1), 0) AS free_balance,
       COALESCE((SELECT paid_balance FROM user_credits WHERE user_id = $1), 0) AS paid_balance,
       COALESCE((SELECT grace_credits_used FROM user_credits WHERE user_id = $1), 0) AS grace_credits_used,
       (SELECT count(*) FROM credit_transactions WHERE user_id = $1 AND type = 'initial_free') AS initial_free_count,
       (SELECT count(*) FROM credit_transactions WHERE user_id = $1 AND type = 'welcome_bonus') AS welcome_bonus_count`,
    [canonical],
  );
  const totals = invariant.rows[0];
  if (
    Number(totals?.free_balance ?? 0) < 0 ||
    Number(totals?.paid_balance ?? 0) < 0 ||
    Number(totals?.grace_credits_used ?? 0) < 0 ||
    Number(totals?.initial_free_count ?? 0) > 1 ||
    Number(totals?.welcome_bonus_count ?? 0) > 1
  ) {
    throw new Error("Credit invariant failed after identity recovery; all changes were rolled back");
  }
  return {
    transactionsDeduplicated: Number(duplicateTx.rowCount ?? 0),
    duplicateFree,
    duplicatePaid,
  };
}

async function mergeAffiliateData(database: Queryable, canonical: string, legacy: string): Promise<void> {
  const canonicalAffiliate = await database.query("SELECT id FROM affiliates WHERE user_id = $1 ORDER BY created_at ASC NULLS FIRST LIMIT 1", [canonical]);
  const legacyAffiliates = await database.query("SELECT id FROM affiliates WHERE user_id = $1", [legacy]);
  for (const row of legacyAffiliates.rows) {
    if (canonicalAffiliate.rows[0]?.id) {
      await database.query("UPDATE referral_commissions SET affiliate_id = $1 WHERE affiliate_id = $2", [canonicalAffiliate.rows[0].id, row.id]);
      await database.query("DELETE FROM affiliates WHERE id = $1", [row.id]);
    } else {
      await database.query("UPDATE affiliates SET user_id = $1 WHERE id = $2", [canonical, row.id]);
    }
  }
  await database.query("UPDATE referral_commissions SET referred_user_id = $1 WHERE referred_user_id = $2", [canonical, legacy]);
}

async function mergeBillingUser(database: Queryable, canonical: string, legacy: string): Promise<void> {
  const rows = await database.query(
    `SELECT id, stripe_customer_id, stripe_subscription_id, tier_expires_at
       FROM users WHERE id = ANY($1::text[]) FOR UPDATE`,
    [[canonical, legacy]],
  );
  const current = rows.rows.find((row) => row.id === canonical);
  const old = rows.rows.find((row) => row.id === legacy);
  if (!current || !old) throw new Error("The canonical or legacy directory row disappeared during recovery");
  if (current.stripe_customer_id && old.stripe_customer_id && current.stripe_customer_id !== old.stripe_customer_id) {
    throw new Error(`Billing conflict: ${legacy} has a different Stripe customer`);
  }
  if (current.stripe_subscription_id && old.stripe_subscription_id && current.stripe_subscription_id !== old.stripe_subscription_id) {
    throw new Error(`Billing conflict: ${legacy} has a different Stripe subscription`);
  }
  await database.query(
    `UPDATE users
        SET stripe_customer_id = COALESCE(stripe_customer_id, $1),
            stripe_subscription_id = COALESCE(stripe_subscription_id, $2),
            tier_expires_at = CASE
              WHEN tier_expires_at IS NULL THEN $3
              WHEN $3 IS NULL THEN tier_expires_at
              ELSE GREATEST(tier_expires_at, $3)
            END
      WHERE id = $4`,
    [old.stripe_customer_id, old.stripe_subscription_id, old.tier_expires_at, canonical],
  );
}

async function mergeLegacyUser(database: Queryable, canonical: string, legacy: string): Promise<{ moved: Record<string, number>; skipped: Record<string, number> }> {
  const moved: Record<string, number> = {};
  const skipped: Record<string, number> = {};
  const simpleTables = [
    ["pathways", "pathways"],
    ["files", "files"],
    ["nclexQuestions", "nclex_generated_questions"],
    ["nclexGenerations", "nclex_file_generations"],
    ["medMathAttempts", "med_math_attempts"],
    ["pathwayGenerations", "pathway_generations"],
  ] as const;
  for (const [key, table] of simpleTables) {
    const result = await database.query(`UPDATE ${table} SET user_id = $1 WHERE user_id = $2`, [canonical, legacy]);
    moved[key] = Number(result.rowCount ?? 0);
  }
  moved.savedItems = await mergeUniqueOwnerTable(database, "saved_items", "kind", canonical, legacy);
  moved.featureEntitlements = await mergeUniqueOwnerTable(
    database,
    "feature_entitlements",
    "feature_key",
    canonical,
    legacy,
  );
  moved.pathwayProgress = await mergeProgress(database, canonical, legacy);
  moved.reviewItems = await mergeReviewItems(database, canonical, legacy);
  moved.miniQuizScores = await mergeMiniQuiz(database, canonical, legacy);
  moved.medMathProgress = await mergeMedMathProgress(database, canonical, legacy);
  moved.preferences = await mergeSingleRow(database, "user_preferences", canonical, legacy);
  moved.streaks = await mergeSingleRow(database, "user_streaks", canonical, legacy);
  const creditResult = await mergeCredits(database, canonical, legacy);
  skipped.creditTransactions = creditResult.transactionsDeduplicated;
  await database.query(
    `DELETE FROM invoice_credit_grants legacy
      WHERE legacy.user_id = $1
        AND EXISTS (SELECT 1 FROM invoice_credit_grants current
                    WHERE current.user_id = $2 AND current.invoice_id = legacy.invoice_id)`,
    [legacy, canonical],
  );
  const grants = await database.query("UPDATE invoice_credit_grants SET user_id = $1 WHERE user_id = $2", [canonical, legacy]);
  moved.invoiceCreditGrants = Number(grants.rowCount ?? 0);
  await mergeAffiliateData(database, canonical, legacy);
  const link = await database.query(
    `INSERT INTO account_identity_links (legacy_user_id, canonical_user_id, verified_email)
     SELECT $1, $2, lower(trim(email)) FROM users WHERE id = $2
     ON CONFLICT (legacy_user_id) DO NOTHING`,
    [legacy, canonical],
  );
  if (Number(link.rowCount ?? 0) === 0) {
    const linked = await database.query("SELECT canonical_user_id FROM account_identity_links WHERE legacy_user_id = $1", [legacy]);
    if (linked.rows[0]?.canonical_user_id !== canonical) {
      throw new Error(`Legacy Clerk ID ${legacy} is already linked to another canonical account`);
    }
  }
  return { moved, skipped };
}

/**
 * Executes the previously reviewed report. The advisory lock, row locks,
 * idempotent identity link, and single transaction make retries safe.
 */
export async function executeAccountRecovery(
  report: AccountRecoveryReport,
  databasePool = pool,
): Promise<RecoveryResult> {
  if (!report.safeToRecover) throw new Error("Recovery report contains an unresolved identity or billing conflict");
  if (report.candidates.length === 0) return { report, reassigned: {}, skippedConflicts: {} };

  const client = await databasePool.connect();
  const reassigned: Record<string, number> = {};
  const skippedConflicts: Record<string, number> = {};
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [report.canonicalUserId]);
    for (const candidate of report.candidates) {
      const verified = await client.query(
        `SELECT id, email FROM users WHERE id = ANY($1::text[]) FOR UPDATE`,
        [[report.canonicalUserId, candidate.userId]],
      );
      const canonical = verified.rows.find((row: any) => row.id === report.canonicalUserId);
      const legacy = verified.rows.find((row: any) => row.id === candidate.userId);
      if (!canonical || !legacy || normalizeEmail(String(legacy.email ?? "")) !== report.verifiedEmail) {
        throw new Error(`Identity changed while recovery was waiting to commit (${candidate.userId})`);
      }
      await mergeBillingUser(client, report.canonicalUserId, candidate.userId);
      const result = await mergeLegacyUser(client, report.canonicalUserId, candidate.userId);
      for (const [key, value] of Object.entries(result.moved)) reassigned[key] = (reassigned[key] ?? 0) + value;
      for (const [key, value] of Object.entries(result.skipped)) skippedConflicts[key] = (skippedConflicts[key] ?? 0) + value;
    }
    await client.query("COMMIT");
    logger.info(
      { canonicalUserId: report.canonicalUserId, candidateCount: report.candidates.length, reassigned, skippedConflicts },
      "account recovery committed",
    );
    return { report, reassigned, skippedConflicts };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function initAccountRecoveryTables(): Promise<void> {
  await ensureRecoveryTables(pool);
}