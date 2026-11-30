-- Migration 0003 — invoice_credit_grants table + welcome_bonus uniqueness index
--
-- invoice_credit_grants.invoice_id (PRIMARY KEY) is the DB-enforced uniqueness
-- gate used by grantInvoiceCreditsAtomically in credits.ts.  Concurrent calls
-- from different Stripe event types (invoice.paid vs invoice.payment_succeeded),
-- or from the admin backfill endpoint and the live webhook, compete on this
-- single row: only the first committed INSERT grants credits; all others receive
-- 0 RETURNING rows and return immediately without touching credit balances.
--
-- credit_transactions_welcome_bonus_unique mirrors the existing
-- credit_transactions_initial_free_unique partial index pattern: ensures at most
-- one welcome_bonus credit_transaction per user even under concurrent grants for
-- different invoices from the same new subscriber.

-- ── Step 1: Create the idempotency gate table ─────────────────────────────────

CREATE TABLE "invoice_credit_grants" (
	"invoice_id"    text      PRIMARY KEY NOT NULL,
	"user_id"       text      NOT NULL,
	"plan_name"     text      NOT NULL,
	"allotment"     integer   NOT NULL,
	"grace_repaid"  integer   DEFAULT 0 NOT NULL,
	"welcome_bonus" integer   DEFAULT 0 NOT NULL,
	"granted_at"    timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

-- ── Step 2: Seed invoice_credit_grants from existing subscription_allotment ───
--
-- Backfill idempotency requires that every invoice already credited before this
-- migration have a row in invoice_credit_grants so the backfill endpoint and the
-- live webhook path both see "already granted" for historical invoices.
--
-- subscription_allotment credit_transactions contain the invoiceId in their
-- metadata JSON (written by the credit grant logic).  Each such row represents
-- a successfully committed credit grant — inserting a matching
-- invoice_credit_grants row prevents any re-grant when the backfill runs over
-- the same historical date range.
--
-- ON CONFLICT DO NOTHING makes this step idempotent if the migration is re-run.
INSERT INTO invoice_credit_grants
  (invoice_id, user_id, plan_name, allotment, grace_repaid, welcome_bonus, granted_at)
SELECT
  ct.metadata->>'invoiceId'                                         AS invoice_id,
  ct.user_id,
  COALESCE(ct.metadata->>'planName',   'unknown')                   AS plan_name,
  COALESCE((ct.metadata->>'allotment')::integer, 0)                 AS allotment,
  COALESCE((ct.metadata->>'graceDebtRepaid')::integer, 0)           AS grace_repaid,
  0                                                                  AS welcome_bonus,
  ct.created_at                                                      AS granted_at
FROM credit_transactions ct
WHERE ct.type            = 'subscription_allotment'
  AND ct.metadata->>'invoiceId' IS NOT NULL
ON CONFLICT (invoice_id) DO NOTHING;
--> statement-breakpoint

-- ── Step 3: Reconcile duplicate welcome_bonus rows ────────────────────────────
--
-- The prior check-then-write welcome-bonus implementation was race-prone when
-- Stripe delivered invoice.paid and invoice.payment_succeeded concurrently for
-- the same charge (different event IDs → both passed the event-level gate →
-- both could INSERT a welcome_bonus row).  Before creating the uniqueness
-- index, identify and remove duplicates.
--
-- Approach: keep the chronologically earliest welcome_bonus row per user.
-- For each row that will be deleted, subtract its exact amount from paid_balance
-- (correct regardless of whether the earliest row is the smallest amount).
-- Deletion is auditable through the corresponding paid_balance adjustment and
-- the fact that the retained row preserves the original grant timestamp.
DO $$
DECLARE
  dup RECORD;
BEGIN
  FOR dup IN
    -- Identify users with duplicates; compute the sum of the rows to be deleted
    -- (all rows except the earliest, identified by (created_at ASC, id ASC) tie-break).
    WITH earliest AS (
      SELECT DISTINCT ON (user_id) id, user_id
      FROM   credit_transactions
      WHERE  type = 'welcome_bonus'
      ORDER  BY user_id, created_at ASC, id ASC
    )
    SELECT
      ct.user_id,
      SUM(ct.amount)::bigint AS excess_amount
    FROM   credit_transactions ct
    JOIN   earliest e ON e.user_id = ct.user_id AND ct.id != e.id
    WHERE  ct.type = 'welcome_bonus'
    GROUP  BY ct.user_id
  LOOP
    -- Subtract the exact sum of amounts being deleted (not SUM-MIN, which would
    -- be wrong if the earliest row is not the smallest amount).
    UPDATE user_credits
    SET    paid_balance = GREATEST(0, paid_balance - dup.excess_amount),
           updated_at   = now()
    WHERE  user_id = dup.user_id;

    -- Delete all welcome_bonus rows except the earliest for this user.
    DELETE FROM credit_transactions
    WHERE  type    = 'welcome_bonus'
      AND  user_id = dup.user_id
      AND  id != (
        SELECT id
        FROM   credit_transactions
        WHERE  type    = 'welcome_bonus'
          AND  user_id = dup.user_id
        ORDER  BY created_at ASC, id ASC
        LIMIT  1
      );
  END LOOP;
END $$;
--> statement-breakpoint

-- ── Step 4: Create uniqueness index (safe after deduplication above) ──────────
CREATE UNIQUE INDEX "credit_transactions_welcome_bonus_unique"
	ON "credit_transactions" USING btree ("user_id")
	WHERE type = 'welcome_bonus';
