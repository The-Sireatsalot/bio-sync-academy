import { db, pool } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "./logger";

export const FREE_MONTHLY_ALLOTMENT = 45;

export const TIER_PAID_ALLOTMENTS: Record<string, number> = {
  Free: 0,
  Pro: 630,
  "Pro Plus": 2250,
  Max: 6300,
};

export const ACTION_COSTS = {
  maia: 1,
  practice_deck: 3,
  nclex_gen: 5,
  pathway_gen: 30,
  feature_unlock: 1,
} as const;
export type CreditAction = keyof typeof ACTION_COSTS;

export const CREDIT_PACKS = [
  { id: "starter", label: "Starter", credits: 180, priceCents: 999 },
  { id: "standard", label: "Standard", credits: 450, priceCents: 2499 },
  { id: "power", label: "Power", credits: 1350, priceCents: 4999 },
  { id: "cohort", label: "Cohort Pack", credits: 10000, priceCents: 29900 },
] as const;
export type CreditPackId = typeof CREDIT_PACKS[number]["id"];

export const WELCOME_BONUSES: Record<string, number> = {
  Pro: 180,
  "Pro Plus": 450,
  Max: 630,
};

export const REFERRAL_BONUS_CREDITS = 180;
export const GRACE_MESSAGE_LIMIT = 5;
export const GRACE_TOPUP_WINDOW_DAYS = 30;

export type DeductResult =
  | { ok: true; freeDeducted: number; paidDeducted: number; newFreeBalance: number; newPaidBalance: number }
  | { ok: false; creditsNeeded: number; creditsAvailable: number };

/**
 * Ensures a credit row exists for the user. Creates a structural row with free_balance = 0.
 * Does NOT grant any credits — that is the exclusive responsibility of initFreeCreditsForNewUser.
 */
export async function ensureUserCredits(userId: string): Promise<void> {
  await db.execute(sql`
    INSERT INTO user_credits (user_id, free_balance, paid_balance, grace_credits_used, free_credits_reset_at, created_at, updated_at)
    VALUES (${userId}, 0, 0, 0, date_trunc('month', now()) + interval '1 month', now(), now())
    ON CONFLICT (user_id) DO NOTHING
  `);
}

/**
 * Recovery guard called before any balance read or credit spend.
 * If the user has no 'initial_free' transaction (missed Clerk webhook or pre-migration user),
 * runs initFreeCreditsForNewUser so they always arrive with their 45-credit monthly allotment.
 * The idempotency index on credit_transactions makes this safe to call concurrently.
 */
async function ensureInitialized(userId: string): Promise<void> {
  const rows = await db.execute(sql`
    SELECT id FROM credit_transactions WHERE user_id = ${userId} AND type = 'initial_free' LIMIT 1
  `);
  if (rows.rows.length === 0) {
    await initFreeCreditsForNewUser(userId);
  }
}

export async function initFreeCreditsForNewUser(userId: string): Promise<void> {
  // Atomic idempotency guard: a partial unique index on credit_transactions(user_id)
  // WHERE type = 'initial_free' ensures only one initial_free row can ever exist per user.
  // ON CONFLICT (user_id) WHERE type = 'initial_free' will conflict on that index
  // regardless of the random UUID primary key. Concurrent/duplicate calls (e.g. Clerk
  // webhook retries) see 0 RETURNING rows and skip the balance grant.
  const txResult = await db.execute(sql`
    INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
    VALUES (gen_random_uuid(), ${userId}, ${FREE_MONTHLY_ALLOTMENT}, 'initial_free', NULL, NULL, now())
    ON CONFLICT (user_id) WHERE type = 'initial_free' DO NOTHING
    RETURNING id
  `);

  if (txResult.rows.length === 0) {
    // Already initialized — a prior call succeeded; nothing to do.
    return;
  }

  // First confirmed call: upsert user_credits row with the full monthly allotment.
  // ON CONFLICT handles the case where ensureUserCredits() ran first (free_balance=0).
  await db.execute(sql`
    INSERT INTO user_credits (user_id, free_balance, paid_balance, grace_credits_used, free_credits_reset_at, created_at, updated_at)
    VALUES (${userId}, ${FREE_MONTHLY_ALLOTMENT}, 0, 0, date_trunc('month', now()) + interval '1 month', now(), now())
    ON CONFLICT (user_id) DO UPDATE SET
      free_balance = ${FREE_MONTHLY_ALLOTMENT},
      updated_at = now()
  `);
}

/**
 * Owner/tester override allotment: users whose email is in MAX_TIER_EMAILS get
 * the Max monthly paid allotment even without a Stripe subscription (their plan
 * is already overridden to Max in getPlanName). Skips users with an active
 * Stripe subscription — those get their allotment from the Stripe webhook.
 * Idempotent per calendar month via a NOT EXISTS guard on credit_transactions.
 */
async function maybeGrantOverrideAllotment(userId: string): Promise<void> {
  try {
    const maxEmails = (process.env.MAX_TIER_EMAILS ?? "")
      .split(",").map(e => e.trim().toLowerCase()).filter(Boolean);
    if (maxEmails.length === 0) return;

    const userRows = await db.execute(sql`
      SELECT email, stripe_subscription_id FROM users WHERE id = ${userId}
    `);
    const u = userRows.rows[0] as { email: string | null; stripe_subscription_id: string | null } | undefined;
    if (!u?.email || !maxEmails.includes(u.email.toLowerCase())) return;
    if (u.stripe_subscription_id) return; // real subscription handles credits via webhook

    const allotment = TIER_PAID_ALLOTMENTS["Max"];
    // Single atomic statement: the ledger insert and balance increment commit
    // (or fail) together, so a grant can never be recorded without crediting
    // the balance. Concurrency safety comes from the partial unique index
    // credit_tx_override_monthly_unique on (user_id, metadata->>'month')
    // WHERE type = 'override_monthly' — concurrent callers conflict and no-op.
    // Also skips the month entirely if a Stripe subscription allotment was
    // already granted this month (checkout completing mid-request).
    const result = await db.execute(sql`
      WITH ins AS (
        INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
        SELECT gen_random_uuid(), ${userId}, ${allotment}, 'override_monthly', NULL,
               jsonb_build_object('month', to_char(now(), 'YYYY-MM')), now()
        WHERE NOT EXISTS (
          SELECT 1 FROM credit_transactions
          WHERE user_id = ${userId}
            AND type = 'subscription_allotment'
            AND created_at >= date_trunc('month', now())
        )
        ON CONFLICT (user_id, (metadata->>'month')) WHERE type = 'override_monthly' DO NOTHING
        RETURNING id
      )
      UPDATE user_credits
      SET paid_balance = paid_balance + ${allotment}, updated_at = now()
      WHERE user_id = ${userId} AND EXISTS (SELECT 1 FROM ins)
    `);
    if ((result as any).rowCount > 0) {
      logger.info({ userId, allotment }, "credits: override monthly allotment granted");
    }
  } catch (err: any) {
    logger.warn({ err: err?.message, userId }, "credits: maybeGrantOverrideAllotment failed");
  }
}

export async function getBalance(userId: string): Promise<{
  freeBalance: number;
  paidBalance: number;
  total: number;
  graceCreditsUsed: number;
}> {
  // Recovery: grant initial free credits if the user was never initialized
  // (missed Clerk webhook or pre-migration row). ensureInitialized is idempotent.
  await ensureUserCredits(userId);
  await ensureInitialized(userId);
  await maybeResetFreeCredits(userId);
  await maybeGrantOverrideAllotment(userId);
  const rows = await db.execute(sql`
    SELECT free_balance, paid_balance, grace_credits_used
    FROM user_credits
    WHERE user_id = ${userId}
  `);
  const row = rows.rows[0] as { free_balance: number; paid_balance: number; grace_credits_used: number } | undefined;
  const free = row?.free_balance ?? 0;
  const paid = row?.paid_balance ?? 0;
  const grace = row?.grace_credits_used ?? 0;
  return { freeBalance: free, paidBalance: paid, total: free + paid, graceCreditsUsed: grace };
}

async function maybeResetFreeCredits(userId: string): Promise<void> {
  try {
    await db.execute(sql`
      UPDATE user_credits
      SET
        free_balance = ${FREE_MONTHLY_ALLOTMENT},
        free_credits_reset_at = date_trunc('month', now()) + interval '1 month',
        updated_at = now()
      WHERE user_id = ${userId}
        AND (
          free_credits_reset_at IS NULL
          OR free_credits_reset_at <= now()
        )
    `);
  } catch (err: any) {
    logger.warn({ err: err?.message, userId }, "credits: maybeResetFreeCredits failed");
  }
}

export async function deductCredits(
  userId: string,
  amount: number,
  action: CreditAction,
  metadata?: Record<string, unknown>,
): Promise<DeductResult> {
  // Recovery: initialize credits if missed on signup before any spend attempt.
  await ensureUserCredits(userId);
  await ensureInitialized(userId);
  await maybeResetFreeCredits(userId);
  await maybeGrantOverrideAllotment(userId);

  try {
    const result = await db.execute(sql`
      WITH locked AS (
        SELECT free_balance, paid_balance, grace_credits_used
        FROM user_credits
        WHERE user_id = ${userId}
        FOR UPDATE
      ),
      computed AS (
        SELECT
          free_balance,
          paid_balance,
          grace_credits_used,
          LEAST(free_balance, ${amount}) AS free_deduct,
          GREATEST(0, ${amount} - free_balance) AS paid_deduct
        FROM locked
      ),
      updated AS (
        UPDATE user_credits
        SET
          free_balance = GREATEST(0, free_balance - ${amount}),
          paid_balance = GREATEST(0, paid_balance - GREATEST(0, ${amount} - free_balance)),
          updated_at = now()
        WHERE user_id = ${userId}
          AND (free_balance + paid_balance) >= ${amount}
        RETURNING free_balance, paid_balance
      )
      SELECT
        computed.free_balance AS old_free,
        computed.paid_balance AS old_paid,
        computed.free_deduct,
        computed.paid_deduct,
        updated.free_balance AS new_free,
        updated.paid_balance AS new_paid,
        (SELECT COUNT(*) FROM updated) AS updated_count
      FROM computed
      LEFT JOIN updated ON true
    `);

    const row = result.rows[0] as any;
    if (!row || Number(row.updated_count) === 0) {
      const oldFree = Number(row?.old_free ?? 0);
      const oldPaid = Number(row?.old_paid ?? 0);
      return { ok: false, creditsNeeded: amount, creditsAvailable: oldFree + oldPaid };
    }

    const freeDeducted = Number(row.free_deduct);
    const paidDeducted = Number(row.paid_deduct);

    await db.execute(sql`
      INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
      VALUES (gen_random_uuid(), ${userId}, ${-amount}, 'deduction', ${action}, ${JSON.stringify(metadata ?? {})}, now())
    `);

    return {
      ok: true,
      freeDeducted,
      paidDeducted,
      newFreeBalance: Number(row.new_free),
      newPaidBalance: Number(row.new_paid),
    };
  } catch (err: any) {
    logger.error({ err: err?.message, userId, amount, action }, "credits: deductCredits failed");
    throw err;
  }
}

export async function addCredits(
  userId: string,
  amount: number,
  type: string,
  isFree: boolean,
  metadata?: Record<string, unknown>,
): Promise<void> {
  await ensureUserCredits(userId);
  if (isFree) {
    await db.execute(sql`
      UPDATE user_credits
      SET free_balance = free_balance + ${amount}, updated_at = now()
      WHERE user_id = ${userId}
    `);
  } else {
    await db.execute(sql`
      UPDATE user_credits
      SET paid_balance = paid_balance + ${amount}, updated_at = now()
      WHERE user_id = ${userId}
    `);
  }
  await db.execute(sql`
    INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
    VALUES (gen_random_uuid(), ${userId}, ${amount}, ${type}, NULL, ${JSON.stringify(metadata ?? {})}, now())
  `);
}

/**
 * Refunds pathway-generation credits for a specific generation job, exactly
 * once per genId no matter how many times it is called.
 *
 * Idempotency is enforced by the DB itself (not by the caller's control flow):
 * a partial unique index — credit_tx_refund_pathway_gen_unique on
 * credit_transactions (user_id, (metadata->>'genId')) WHERE type =
 * 'refund_pathway_gen' — means a second INSERT for the same genId conflicts
 * and is skipped, and the balance UPDATE only runs when the INSERT actually
 * landed. This makes it safe to retry after a crash between "credited the
 * ledger" and "marked the job row refunded" — the retry either lands the
 * one-and-only refund, or safely no-ops if it already did.
 */
export async function refundPathwayGenerationCredits(
  userId: string,
  amount: number,
  genId: string,
): Promise<void> {
  await ensureUserCredits(userId);
  await db.execute(sql`
    WITH ins AS (
      INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
      SELECT gen_random_uuid(), ${userId}, ${amount}, 'refund_pathway_gen', NULL,
             jsonb_build_object('genId', CAST(${genId} AS text), 'reason', 'generation_failed'), now()
      WHERE NOT EXISTS (
        SELECT 1 FROM credit_transactions
        WHERE user_id = ${userId} AND type = 'refund_pathway_gen'
          AND metadata->>'genId' = CAST(${genId} AS text)
      )
      ON CONFLICT (user_id, (metadata->>'genId')) WHERE type = 'refund_pathway_gen' DO NOTHING
      RETURNING id
    )
    UPDATE user_credits
    SET free_balance = free_balance + ${amount}, updated_at = now()
    WHERE user_id = ${userId} AND EXISTS (SELECT 1 FROM ins)
  `);
}

export async function transferCredits(
  senderId: string,
  receiverUserId: string,
  amount: number,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!Number.isInteger(amount) || amount < 45 || amount % 45 !== 0) {
    return { ok: false, error: "Transfer amount must be a whole multiple of 45 (minimum 45)" };
  }

  await ensureUserCredits(senderId);
  await ensureUserCredits(receiverUserId);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Lock sender row and check balance
    const lockRes = await client.query(
      "SELECT paid_balance FROM user_credits WHERE user_id = $1 FOR UPDATE",
      [senderId],
    );
    const senderPaid = Number(lockRes.rows[0]?.paid_balance ?? 0);
    if (senderPaid < amount) {
      await client.query("ROLLBACK");
      return { ok: false, error: `Insufficient paid credits. You have ${senderPaid} but need ${amount}.` };
    }

    const txMeta = JSON.stringify({ senderId, receiverUserId, amount });

    // Debit sender
    await client.query(
      "UPDATE user_credits SET paid_balance = paid_balance - $1, updated_at = now() WHERE user_id = $2",
      [amount, senderId],
    );

    // Repay receiver's grace debt from the incoming transfer, then credit the net
    const graceRow = await client.query(
      "SELECT grace_credits_used FROM user_credits WHERE user_id = $1",
      [receiverUserId],
    );
    const receiverGrace = Number(graceRow.rows[0]?.grace_credits_used ?? 0);
    const graceRepaid = Math.min(receiverGrace, amount);
    const netToReceiver = amount - graceRepaid;

    if (graceRepaid > 0) {
      await client.query(
        "UPDATE user_credits SET grace_credits_used = GREATEST(0, grace_credits_used - $1), updated_at = now() WHERE user_id = $2",
        [graceRepaid, receiverUserId],
      );
      await client.query(
        `INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'grace_repayment', NULL, '{}', now())`,
        [receiverUserId, -graceRepaid],
      );
    }
    if (netToReceiver > 0) {
      await client.query(
        "UPDATE user_credits SET paid_balance = paid_balance + $1, updated_at = now() WHERE user_id = $2",
        [netToReceiver, receiverUserId],
      );
    }

    await client.query(
      `INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
       VALUES (gen_random_uuid(), $1, $2, 'transfer_sent', NULL, $3, now()),
              (gen_random_uuid(), $4, $5, 'transfer_received', NULL, $6, now())`,
      [senderId, -amount, txMeta, receiverUserId, amount, txMeta],
    );

    await client.query("COMMIT");
    return { ok: true };
  } catch (err: any) {
    await client.query("ROLLBACK").catch(() => {});
    logger.error({ err: err?.message, senderId, receiverUserId, amount }, "credits: transferCredits failed");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Sentinel event_id used to record the timestamp of the last successfully
 * verified Stripe webhook delivery. Written once per delivery (after signature
 * verification passes) regardless of which business handler ran.
 */
export const STRIPE_WEBHOOK_HEARTBEAT_ID = "__stripe_webhook_health__";

/**
 * Upserts a heartbeat row into stripe_events so the health monitor can detect
 * webhook silence. Called in the webhook route immediately after signature
 * verification succeeds — before any business logic — so every legitimately
 * delivered event advances the timestamp, not just ones that trigger credits.
 */
export async function recordWebhookHeartbeat(): Promise<void> {
  try {
    await db.execute(sql`
      INSERT INTO stripe_events (event_id, processed_at)
      VALUES (${STRIPE_WEBHOOK_HEARTBEAT_ID}, now())
      ON CONFLICT (event_id) DO UPDATE SET processed_at = now()
    `);
  } catch (err: any) {
    // Non-fatal: a missed heartbeat just means a false-positive alert may fire.
    logger.warn({ err: err?.message }, "recordWebhookHeartbeat: failed to update heartbeat row");
  }
}

export async function isStripeEventProcessed(eventId: string): Promise<boolean> {
  const rows = await db.execute(sql`
    SELECT event_id FROM stripe_events WHERE event_id = ${eventId}
  `);
  return rows.rows.length > 0;
}

export async function markStripeEventProcessed(eventId: string): Promise<void> {
  await db.execute(sql`
    INSERT INTO stripe_events (event_id, processed_at)
    VALUES (${eventId}, now())
    ON CONFLICT (event_id) DO NOTHING
  `);
}

// ─── Atomic invoice credit grant ──────────────────────────────────────────────
//
// grantInvoiceCreditsAtomically is the single shared primitive used by both
// the live webhook path (via _performCreditGrant) and the admin backfill
// endpoint.  It wraps every mutable DB side effect in ONE pool transaction:
//
//   1. INSERT into invoice_credit_grants (invoice_id PRIMARY KEY) — the
//      DB-enforced uniqueness gate.  Concurrent or repeated callers (different
//      event types for the same invoice, backfill + webhook, crash + retry)
//      all compete on the same PRIMARY KEY; only one INSERT returns rows.
//      The loser returns immediately without touching credits.
//
//   2. LOCK user_credits FOR UPDATE — serialises concurrent balance changes
//      for the same user so grace-debt repayment, allotment, and welcome-bonus
//      balance updates are consistent.
//
//   3. Grace debt repayment + allotment write + welcome bonus write — all
//      within the same transaction.  A server crash at any point rolls back
//      everything; on the next retry, step 1 re-competes cleanly because the
//      INSERT never committed.
//
//   4. COMMIT — the committed invoice_credit_grants row is the durable "done"
//      marker; no separate completion-marker write is needed.
//
// The welcome_bonus unique partial index (created in migration
// 0003_invoice_credit_grants.sql) ensures that even if two concurrent
// transactions both win step 1 for different invoices from the same user,
// only one welcome-bonus INSERT succeeds — the other gets ON CONFLICT DO NOTHING.

export type GrantInvoiceCreditsResult =
  | { granted: true;  netCredits: number; welcomeBonus: number }
  | { granted: false };

export type InvoiceReconciliationInput = {
  eventId?: string;
  customerId: string;
  subscriptionId: string;
  invoiceId: string;
  amountPaid: number;
};

export type InvoiceReconciliationRecord = InvoiceReconciliationInput & {
  status: "pending" | "processing" | "failed" | "resolved";
  attempts: number;
};

/**
 * Keeps a paid subscription invoice durable when Stripe delivers it before the
 * local user or subscription mirror is ready. The queue records retryable
 * work; invoice_credit_grants remains the only credit idempotency boundary.
 */
export async function enqueueInvoiceReconciliation(
  input: InvoiceReconciliationInput,
  reason: string,
): Promise<void> {
  await db.execute(sql`
    INSERT INTO invoice_reconciliation_queue
      (invoice_id, event_id, customer_id, subscription_id, amount_paid, status,
       last_error, next_attempt_at, created_at, updated_at)
    VALUES
      (${input.invoiceId}, ${input.eventId ?? null}, ${input.customerId},
       ${input.subscriptionId}, ${input.amountPaid}, 'pending',
       ${reason.slice(0, 1000)}, now(), now(), now())
    ON CONFLICT (invoice_id) DO UPDATE SET
      event_id = COALESCE(EXCLUDED.event_id, invoice_reconciliation_queue.event_id),
      customer_id = EXCLUDED.customer_id,
      subscription_id = EXCLUDED.subscription_id,
      amount_paid = EXCLUDED.amount_paid,
      status = CASE
        WHEN invoice_reconciliation_queue.status = 'resolved' THEN 'resolved'
        ELSE 'pending'
      END,
      last_error = CASE
        WHEN invoice_reconciliation_queue.status = 'resolved'
          THEN invoice_reconciliation_queue.last_error
        ELSE EXCLUDED.last_error
      END,
      next_attempt_at = CASE
        WHEN invoice_reconciliation_queue.status = 'resolved'
          THEN invoice_reconciliation_queue.next_attempt_at
        ELSE now()
      END,
      updated_at = now()
  `);
}

export async function claimInvoiceReconciliation(): Promise<InvoiceReconciliationRecord | null> {
  const result = await db.execute(sql`
    WITH next_job AS (
      SELECT invoice_id
      FROM invoice_reconciliation_queue
      WHERE (
        status IN ('pending', 'failed') AND next_attempt_at <= now()
      ) OR (
        status = 'processing' AND updated_at < now() - interval '10 minutes'
      )
      ORDER BY next_attempt_at ASC, created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE invoice_reconciliation_queue q
    SET status = 'processing',
        attempts = q.attempts + 1,
        updated_at = now()
    FROM next_job
    WHERE q.invoice_id = next_job.invoice_id
    RETURNING q.invoice_id, q.event_id, q.customer_id, q.subscription_id,
              q.amount_paid, q.status, q.attempts
  `);
  const row = result.rows[0] as any;
  if (!row) return null;
  return {
    invoiceId: row.invoice_id,
    eventId: row.event_id ?? undefined,
    customerId: row.customer_id,
    subscriptionId: row.subscription_id,
    amountPaid: Number(row.amount_paid),
    status: row.status,
    attempts: Number(row.attempts),
  };
}

export async function resolveInvoiceReconciliation(invoiceId: string): Promise<void> {
  await db.execute(sql`
    UPDATE invoice_reconciliation_queue
    SET status = 'resolved', last_error = NULL, updated_at = now()
    WHERE invoice_id = ${invoiceId}
  `);
}

export async function failInvoiceReconciliation(
  invoiceId: string,
  reason: string,
  attempts: number,
): Promise<void> {
  const retrySeconds = Math.min(3600, 30 * Math.pow(2, Math.max(0, attempts - 1)));
  await db.execute(sql`
    UPDATE invoice_reconciliation_queue
    SET status = 'failed',
        last_error = ${reason.slice(0, 1000)},
        next_attempt_at = now() + (${retrySeconds} * interval '1 second'),
        updated_at = now()
    WHERE invoice_id = ${invoiceId}
  `);
}

/**
 * Atomically grants subscription credits for a paid invoice.
 *
 * Returns `{ granted: true, ... }` on first successful grant, or
 * `{ granted: false }` when the invoice was already granted (idempotent replay).
 *
 * Throws on unexpected DB errors so the caller can propagate the failure.
 */
export async function grantInvoiceCreditsAtomically(opts: {
  invoiceId: string;
  userId: string;
  planName: string;
  allotment: number;
  bonus: number;
}): Promise<GrantInvoiceCreditsResult> {
  const { invoiceId, userId, planName, allotment, bonus } = opts;

  // Ensure the user_credits row exists before we lock it inside the transaction.
  // (ensureUserCredits is safe to call concurrently; it uses ON CONFLICT DO NOTHING.)
  await ensureUserCredits(userId);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // ── Step 1: DB-enforced uniqueness gate ───────────────────────────────────
    // invoice_id is the PRIMARY KEY — only one INSERT can succeed per invoiceId
    // regardless of which event type triggered the call.  invoice.paid and
    // invoice.payment_succeeded for the same charge both carry the same invoiceId
    // and both lose if the other committed first.
    const grantRow = await client.query(
      `INSERT INTO invoice_credit_grants
         (invoice_id, user_id, plan_name, allotment, grace_repaid, welcome_bonus, granted_at)
       VALUES ($1, $2, $3, $4, 0, 0, now())
       ON CONFLICT (invoice_id) DO NOTHING
       RETURNING invoice_id`,
      [invoiceId, userId, planName, allotment],
    );

    if (grantRow.rows.length === 0) {
      // Another caller committed first (or is in the process of committing).
      await client.query("COMMIT");
      return { granted: false };
    }

    // ── Step 2: Lock user row for consistent balance arithmetic ───────────────
    await client.query(
      "SELECT 1 FROM user_credits WHERE user_id = $1 FOR UPDATE",
      [userId],
    );

    // ── Step 3a: Grace debt repayment ─────────────────────────────────────────
    const graceRow = await client.query(
      "SELECT grace_credits_used FROM user_credits WHERE user_id = $1",
      [userId],
    );
    const graceDebt   = Number(graceRow.rows[0]?.grace_credits_used ?? 0);
    const graceRepaid = Math.min(graceDebt, allotment);
    const netCredits  = allotment - graceRepaid;

    if (graceRepaid > 0) {
      await client.query(
        "UPDATE user_credits SET grace_credits_used = GREATEST(0, grace_credits_used - $1), updated_at = now() WHERE user_id = $2",
        [graceRepaid, userId],
      );
      await client.query(
        "INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at) VALUES (gen_random_uuid(), $1, $2, 'grace_repayment', NULL, '{}', now())",
        [userId, -graceRepaid],
      );
    }

    // ── Step 3b: Allotment grant ───────────────────────────────────────────────
    if (netCredits > 0) {
      await client.query(
        "UPDATE user_credits SET paid_balance = paid_balance + $1, updated_at = now() WHERE user_id = $2",
        [netCredits, userId],
      );
      await client.query(
        `INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'subscription_allotment', NULL, $3, now())`,
        [userId, netCredits, JSON.stringify({ planName, invoiceId, allotment, graceDebtRepaid: graceRepaid })],
      );
    }

    // ── Step 3c: Welcome bonus (first paid invoice only) ──────────────────────
    // Uses ON CONFLICT on the credit_transactions_welcome_bonus_unique partial
    // index so concurrent grants for different invoices from the same user are
    // still safe: only one INSERT lands and updates the balance.
    let actualBonus = 0;
    if (bonus > 0) {
      const bonusResult = await client.query(
        `INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'welcome_bonus', NULL, $3, now())
         ON CONFLICT (user_id) WHERE type = 'welcome_bonus' DO NOTHING
         RETURNING id`,
        [userId, bonus, JSON.stringify({ planName })],
      );
      if (bonusResult.rows.length > 0) {
        actualBonus = bonus;
        await client.query(
          "UPDATE user_credits SET paid_balance = paid_balance + $1, updated_at = now() WHERE user_id = $2",
          [bonus, userId],
        );
      }
    }

    // ── Step 4: Record actual amounts for auditing ────────────────────────────
    await client.query(
      "UPDATE invoice_credit_grants SET grace_repaid = $1, welcome_bonus = $2 WHERE invoice_id = $3",
      [graceRepaid, actualBonus, invoiceId],
    );

    await client.query("COMMIT");
    return { granted: true, netCredits, welcomeBonus: actualBonus };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function hasReceivedPaidCredits(userId: string): Promise<boolean> {
  const rows = await db.execute(sql`
    SELECT id FROM credit_transactions
    WHERE user_id = ${userId}
      AND type IN ('subscription_allotment', 'pack_purchase', 'welcome_bonus')
    LIMIT 1
  `);
  return rows.rows.length > 0;
}

export async function getGraceCreditsUsed(userId: string): Promise<number> {
  const rows = await db.execute(sql`
    SELECT grace_credits_used FROM user_credits WHERE user_id = ${userId}
  `);
  if (rows.rows.length === 0) return 0;
  return Number((rows.rows[0] as any).grace_credits_used ?? 0);
}

export async function isGraceEligible(userId: string): Promise<boolean> {
  const used = await getGraceCreditsUsed(userId);
  if (used >= GRACE_MESSAGE_LIMIT) return false;

  if (used > 0) {
    const firstGrace = await db.execute(sql`
      SELECT created_at FROM credit_transactions
      WHERE user_id = ${userId} AND type = 'grace'
      ORDER BY created_at ASC
      LIMIT 1
    `);
    if (firstGrace.rows.length > 0) {
      const firstAt = new Date((firstGrace.rows[0] as any).created_at).getTime();
      const windowMs = GRACE_TOPUP_WINDOW_DAYS * 24 * 60 * 60 * 1000;
      if (Date.now() - firstAt > windowMs) {
        // Grace window expired — permanently deny until a top-up clears the grace debt
        // (deductGraceDebt resets grace_credits_used when a subscription/pack arrives)
        return false;
      }
    }
  }

  return true;
}

export async function recordGraceCredit(userId: string): Promise<void> {
  await db.execute(sql`
    UPDATE user_credits
    SET grace_credits_used = grace_credits_used + 1, updated_at = now()
    WHERE user_id = ${userId}
  `);
  await db.execute(sql`
    INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
    VALUES (gen_random_uuid(), ${userId}, -1, 'grace', 'maia', '{}', now())
  `);
}

/**
 * Repays grace debt from an incoming top-up amount.
 * Only clears the grace counter — it does NOT touch existing paid_balance.
 * The caller receives a reduced net amount to credit (topupAmount - debtRepaid).
 */
export async function deductGraceDebt(userId: string, topupAmount: number): Promise<number> {
  const graceUsed = await getGraceCreditsUsed(userId);
  if (graceUsed === 0) return topupAmount;

  const debtToRepay = Math.min(graceUsed, topupAmount);
  await db.execute(sql`
    UPDATE user_credits
    SET
      grace_credits_used = GREATEST(0, grace_credits_used - ${debtToRepay}),
      updated_at = now()
    WHERE user_id = ${userId}
  `);
  await db.execute(sql`
    INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
    VALUES (gen_random_uuid(), ${userId}, ${-debtToRepay}, 'grace_repayment', NULL, '{}', now())
  `);
  return topupAmount - debtToRepay;
}

/**
 * Grants the monthly subscription credit allotment (plus welcome bonus for
 * first-time paid users) for a given plan. Designed for the admin sync path
 * to recover credits lost during a Stripe webhook gap.
 *
 * - If the user already has a positive paid_balance, the monthly allotment is
 *   still granted (treated as a renewal month) but the welcome bonus is skipped.
 * - Grace debt is repaid from the allotment before crediting the net amount.
 * - Returns the total number of paid credits actually added (0 if planName has
 *   no allotment, or if allotment is fully consumed by grace debt repayment).
 */
export async function grantSubscriptionCreditAllotment(
  userId: string,
  planName: string,
): Promise<number> {
  const { getPaidAllotmentForPlan } = await import("../stripe/priceConfig");

  const allotment = getPaidAllotmentForPlan(planName);
  if (allotment <= 0) return 0;

  await ensureUserCredits(userId);

  const isFirstTime = !(await hasReceivedPaidCredits(userId));

  // Check current paid balance to decide whether to grant (used for logging only;
  // we always grant the monthly allotment regardless, per task spec).
  const netAllotment = await deductGraceDebt(userId, allotment);
  let totalGranted = 0;
  if (netAllotment > 0) {
    await addCredits(userId, netAllotment, "subscription_allotment", false, {
      planName,
      source: "admin_sync",
      allotment,
      graceDebtRepaid: allotment - netAllotment,
    });
    totalGranted += netAllotment;
    logger.info({ userId, planName, allotment, netAllotment }, "credits: admin sync — subscription allotment granted");
  }

  if (isFirstTime) {
    const bonus = WELCOME_BONUSES[planName] ?? 0;
    if (bonus > 0) {
      await addCredits(userId, bonus, "welcome_bonus", false, { planName, source: "admin_sync" });
      totalGranted += bonus;
      logger.info({ userId, planName, bonus }, "credits: admin sync — welcome bonus granted");
    }
  }

  return totalGranted;
}

export async function getTransactionHistory(
  userId: string,
  limit = 20,
  offset = 0,
): Promise<{ transactions: CreditTransaction[]; total: number }> {
  const [rows, countRows] = await Promise.all([
    db.execute(sql`
      SELECT * FROM credit_transactions
      WHERE user_id = ${userId}
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `),
    db.execute(sql`
      SELECT COUNT(*)::int AS total FROM credit_transactions WHERE user_id = ${userId}
    `),
  ]);
  return {
    transactions: rows.rows as CreditTransaction[],
    total: Number((countRows.rows[0] as any)?.total ?? 0),
  };
}

type CreditTransaction = {
  id: string;
  userId: string;
  amount: number;
  type: string;
  action: string | null;
  metadata: unknown;
  createdAt: Date | null;
};
