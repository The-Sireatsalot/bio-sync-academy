import { runMigrations } from "stripe-replit-sync";
import { getStripeSync, getUncachableStripeClient } from "./stripe/stripeClient";
import app from "./app";
import { logger } from "./lib/logger";
import { startReminderScheduler } from "./lib/reminders";
import { startWebhookHealthScheduler } from "./lib/webhookHealthCheck";
import { startClerkSyncRecoveryScheduler } from "./lib/clerkSyncRecovery";
import { startInvoiceCreditAuditScheduler } from "./lib/invoiceCreditAuditScheduler";
import { runInvoiceCreditAuditOnce } from "./lib/invoiceCreditAuditRuntime";
import { loadMedMathSeeds } from "./lib/medMath/seedLoader";
import { pool } from "@workspace/db";
import { markBackfillSuccess, markBackfillFailed } from "./lib/stripeBackfillStatus";
import { refundPathwayGenerationCredits } from "./lib/credits";
import { WebhookHandlers } from "./stripe/webhookHandlers";
import { initNclexTables } from "./lib/nclexSchema";
import { initPathwayGenerationTables } from "./lib/pathwayGenerationSchema";
import { reconcileOrphanedGenerationJobs } from "./lib/generationJobs";
import { runClerkDirectoryBackfill } from "./lib/clerkUserDirectory";
import { initAccountRecoveryTables } from "./lib/accountRecovery";
import { cleanupAbandonedDocumentUploads, recoverDocumentIngestionJobs } from "./routes/files";

async function initDocumentStorageTables() {
  await pool.query(`
    ALTER TABLE files ADD COLUMN IF NOT EXISTS ingestion_progress INTEGER NOT NULL DEFAULT 0;
    CREATE TABLE IF NOT EXISTS file_upload_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      object_path TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      expires_at TIMESTAMPTZ NOT NULL,
      finalized_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS file_upload_sessions_user_status_idx
      ON file_upload_sessions (user_id, status);
  `);
}

async function initStripe() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.warn("DATABASE_URL not set — skipping Stripe schema init");
    return;
  }

  try {
    logger.info("Initializing Stripe schema…");
    await runMigrations({ databaseUrl });
    logger.info("Stripe schema ready");
  } catch (err) {
    logger.warn({ err }, "Stripe init skipped — payments may not work");
  }
}

/**
 * The admin Users directory reads `users.verified` directly so it can return
 * the trust state alongside identity and billing fields. Keep this additive
 * repair in the startup path as well as the checked-in Drizzle migration:
 * published deployments may have a database created before that migration
 * was introduced.
 */
async function initAdminDirectorySchema() {
  if (!process.env.DATABASE_URL) return;
  try {
    await pool.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false
    `);
    logger.info("Admin user directory schema ready");
  } catch (err) {
    logger.error({ err }, "Admin user directory schema init failed — Users tab may not work");
  }
}

async function initInvoiceReconciliationSchema() {
  if (!process.env.DATABASE_URL) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS invoice_reconciliation_queue (
        invoice_id text PRIMARY KEY,
        event_id text,
        customer_id text NOT NULL,
        subscription_id text NOT NULL,
        amount_paid integer NOT NULL DEFAULT 0,
        status text NOT NULL DEFAULT 'pending',
        attempts integer NOT NULL DEFAULT 0,
        last_error text,
        next_attempt_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS invoice_reconciliation_queue_ready_idx
        ON invoice_reconciliation_queue (status, next_attempt_at);
    `);
    logger.info("Invoice reconciliation schema ready");
  } catch (err) {
    logger.error({ err }, "Invoice reconciliation schema init failed");
    throw err;
  }
}

/**
 * Reconciles every successful subscription invoice for linked users. This is
 * invoice-level recovery, not a user-level "has ever received credits" check,
 * so a missed renewal is recovered even after month one was granted.
 */
async function runCreditBackfill(): Promise<void> {
  try {
    const queued = await WebhookHandlers.reconcileQueuedInvoiceCredits();
    logger.info({ resolved: queued.resolved, failed: queued.failed }, "Credit backfill: queued invoice reconciliation pass complete");

    const { rows } = await pool.query<{
      id: string;
      stripe_customer_id: string | null;
      stripe_subscription_id: string;
    }>(`
      SELECT u.id, u.stripe_customer_id, u.stripe_subscription_id
      FROM users u
      WHERE u.stripe_subscription_id IS NOT NULL
    `);

    if (rows.length === 0) {
      logger.info("Credit backfill: no linked subscriptions need invoice reconciliation");
      return;
    }

    const stripe = await getUncachableStripeClient();
    let scanned = 0;
    let granted = 0;
    let alreadyGranted = 0;

    for (const user of rows) {
      try {
        let startingAfter: string | undefined;
        let hasMore = true;
        while (hasMore) {
          const page = await stripe.invoices.list({
            subscription: user.stripe_subscription_id,
            status: "paid",
            limit: 100,
            ...(startingAfter ? { starting_after: startingAfter } : {}),
          });

          for (const invoice of page.data) {
            if (!invoice.id || invoice.subscription !== user.stripe_subscription_id) continue;
            scanned++;
            try {
              const outcome = await WebhookHandlers.reconcileInvoiceCredit({
                eventId: `startup:${invoice.id}`,
                customerId: typeof invoice.customer === "string"
                  ? invoice.customer
                  : (user.stripe_customer_id ?? ""),
                subscriptionId: user.stripe_subscription_id,
                invoiceId: invoice.id,
                amountPaid: invoice.amount_paid ?? 0,
              });
              if (outcome.outcome === "granted") granted++;
              if (outcome.outcome === "already_granted") alreadyGranted++;
            } catch (invoiceErr: any) {
              logger.warn(
                { userId: user.id, invoiceId: invoice.id, err: invoiceErr?.message },
                "Credit backfill: invoice reconciliation deferred",
              );
            }
          }

          hasMore = page.has_more;
          startingAfter = page.data.at(-1)?.id;
          if (page.data.length === 0) hasMore = false;
        }
      } catch (userErr: any) {
        logger.warn({ userId: user.id, err: userErr?.message }, "Credit backfill: failed for user (retryable)");
      }
    }

    const queuedAfter = await WebhookHandlers.reconcileQueuedInvoiceCredits();
    logger.info(
      { users: rows.length, scanned, granted, alreadyGranted, queuedResolved: queuedAfter.resolved, queuedFailed: queuedAfter.failed },
      "Credit backfill complete",
    );
  } catch (err: any) {
    logger.warn({ err: err?.message }, "Credit backfill: reconciliation query failed (retryable)");
  }
}

// Backfill active subscriptions from Stripe so that any subscriber whose
// stripe_subscription_id was never written (e.g. due to webhook delivery
// failures while the endpoint was returning 301 redirects) gets synced.
// This is idempotent — upserts on conflict — so safe to run every startup.
// Runs in the background after the server starts listening so it does not
// block cold-start time as the subscriber count grows.
async function runStripeBackfillInBackground() {
  try {
    const sync = await getStripeSync();
    logger.info("Backfilling Stripe customers and subscriptions (background)…");
    await sync.syncBackfill({ object: "customer" });
    await sync.syncBackfill({ object: "subscription" });
    logger.info("Stripe backfill complete");

    // Reconcile users table: for any user whose stripe_subscription_id is
    // null but who has an active subscription in stripe.subscriptions (matched
    // via stripe.customers → users.stripe_customer_id), write the subscription
    // ID so that getPlanName returns the correct tier going forward.
    await pool.query(`
      UPDATE users u
      SET stripe_subscription_id = s.id
      FROM stripe.subscriptions s
      JOIN stripe.customers c ON c.id = s.customer
      WHERE u.stripe_customer_id = c.id
        AND u.stripe_subscription_id IS NULL
        AND s.status = 'active'
    `);
    logger.info("Reconciled stripe_subscription_id for users missing it");

    // Second pass: grant missing credits to subscribers who have a subscription
    // linked but never received a subscription_allotment (e.g. webhook lost
    // during a server outage). Runs per-user with isolated error handling so
    // one bad account never blocks the rest.
    await runCreditBackfill();

    markBackfillSuccess();
    logger.info(
      { event: "stripe_backfill_complete", status: "success" },
      "STRIPE_BACKFILL: completed successfully",
    );
  } catch (backfillErr: any) {
    // Non-fatal: future webhooks will keep data current; log and continue.
    markBackfillFailed(backfillErr);
    logger.warn(
      { event: "stripe_backfill_complete", status: "failed", err: backfillErr?.message },
      "STRIPE_BACKFILL: failed (non-fatal) — future webhooks will keep data current",
    );
  }
}

// Ensures the three med_math tables exist. This DDL is idempotent (IF NOT EXISTS)
// so it is safe to run on every server startup, including after a fresh deployment
// where `pnpm db:push` was never manually executed.
async function initMedMathTables() {
  if (!process.env.DATABASE_URL) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS med_math_problems (
        id              text          PRIMARY KEY,
        category        text          NOT NULL,
        difficulty      integer       NOT NULL,
        stem            text          NOT NULL,
        question        text          NOT NULL,
        answer_type     text          NOT NULL,
        answer          numeric(10,4),
        unit            text,
        rounding_rule   text,
        tolerance       numeric(6,4)  DEFAULT '0',
        options         jsonb,
        correct_option  text,
        steps           jsonb         NOT NULL,
        formula         text          NOT NULL,
        is_seed         boolean       NOT NULL DEFAULT false,
        created_at      timestamptz   NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS med_math_attempts (
        id                  text        PRIMARY KEY,
        user_id             text        NOT NULL,
        problem_id          text        NOT NULL
          REFERENCES med_math_problems(id) ON DELETE CASCADE,
        submitted_answer    text        NOT NULL,
        is_correct          boolean     NOT NULL,
        time_taken_seconds  integer,
        created_at          timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS med_math_attempts_user_problem_idx
        ON med_math_attempts (user_id, problem_id);

      CREATE TABLE IF NOT EXISTS med_math_progress (
        id                text        PRIMARY KEY,
        user_id           text        NOT NULL,
        category          text        NOT NULL,
        total_attempted   integer     NOT NULL DEFAULT 0,
        total_correct     integer     NOT NULL DEFAULT 0,
        last_attempted_at timestamptz,
        updated_at        timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT med_math_progress_user_id_category_unique UNIQUE (user_id, category)
      );
      CREATE INDEX IF NOT EXISTS med_math_progress_user_category_idx
        ON med_math_progress (user_id, category);
    `);
    logger.info("Med math tables schema ready");
  } catch (err) {
    logger.warn({ err }, "Med math tables init failed — med math feature may not work");
  }
}

// Ensures the mini_quiz_scores table exists. Idempotent — safe to run on every startup
// including a fresh production deploy where pnpm db:push was never run manually.
async function initMiniQuizScores() {
  if (!process.env.DATABASE_URL) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS mini_quiz_scores (
        id         text        PRIMARY KEY,
        user_id    text        NOT NULL,
        date       text        NOT NULL,
        score      integer     NOT NULL,
        total      integer     NOT NULL DEFAULT 5,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT mini_quiz_scores_user_date_ux UNIQUE (user_id, date)
      );
      CREATE INDEX IF NOT EXISTS mini_quiz_scores_user_date_idx
        ON mini_quiz_scores (user_id, date);
    `);
    logger.info("Mini-quiz scores table ready");
  } catch (err) {
    logger.warn({ err }, "Mini-quiz scores table init failed — quiz history may not persist");
  }
}

// Ensures the saved_items (My Library) table exists. Idempotent — safe to run on
// every startup including a fresh production deploy where db push was never run.
async function initSavedItems() {
  if (!process.env.DATABASE_URL) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS saved_items (
        id       text        PRIMARY KEY,
        user_id  text        NOT NULL,
        kind     text        NOT NULL,
        title    text        NOT NULL,
        content  text        NOT NULL DEFAULT '',
        saved_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT saved_items_user_kind_title_ux UNIQUE (user_id, kind, title)
      );
      CREATE INDEX IF NOT EXISTS saved_items_user_idx ON saved_items (user_id);
    `);
    logger.info("Saved items (My Library) table ready");
  } catch (err) {
    logger.warn({ err }, "Saved items table init failed — My Library may not work");
  }
}

// Ensures the feature_entitlements table exists. This DDL is idempotent (IF NOT EXISTS)
// so it is safe to run on every server startup, including in production and after
// a fresh deployment. The unique index enforces at-most-one entitlement per user per feature.
async function initFeatureEntitlements() {
  if (!process.env.DATABASE_URL) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS feature_entitlements (
        id          text        PRIMARY KEY,
        user_id     text        NOT NULL,
        feature_key text        NOT NULL,
        granted_at  timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS feature_entitlements_user_feature_unique
        ON feature_entitlements (user_id, feature_key);
      -- At most one override_monthly grant per user per calendar month —
      -- the concurrency guarantee maybeGrantOverrideAllotment relies on.
      CREATE UNIQUE INDEX IF NOT EXISTS credit_tx_override_monthly_unique
        ON credit_transactions (user_id, (metadata->>'month'))
        WHERE type = 'override_monthly';
    `);
    logger.info("Feature entitlements schema ready");
  } catch (err) {
    logger.warn({ err }, "Feature entitlements schema init failed — token-gated features may not work");
  }
}

const rawPort = process.env["PORT"];
if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);
if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

await initStripe();
await initAdminDirectorySchema();
await initInvoiceReconciliationSchema();
await initFeatureEntitlements();
await initNclexTables(pool);
await initPathwayGenerationTables(pool);
await initMedMathTables();
await initMiniQuizScores();
await initSavedItems();
await initAccountRecoveryTables().catch((err) => {
  logger.warn({ err }, "account recovery schema init failed");
});
await initDocumentStorageTables().catch((err) => {
  logger.warn({ err }, "document storage schema init failed");
});
await loadMedMathSeeds();

// Any pathway-generation job still queued/running belonged to a process that
// is now dead — it will never finish, so leave it stranding a status poller
// forever. Mark those jobs failed and refund the credits charged for them.
// Safe to run on every startup: the reconciliation query only touches rows
// still in a non-terminal status, so it can never double-refund.
await reconcileOrphanedGenerationJobs((userId, amount, genId) =>
  refundPathwayGenerationCredits(userId, amount, genId),
).catch((err) => {
  logger.warn({ err }, "pathway-generation: orphaned-job reconciliation failed at startup");
});
await recoverDocumentIngestionJobs();
await cleanupAbandonedDocumentUploads();
startReminderScheduler();
startWebhookHealthScheduler();
startClerkSyncRecoveryScheduler();
startInvoiceCreditAuditScheduler(() => runInvoiceCreditAuditOnce());

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }
  logger.info({ port }, "Server listening");

  // Reconcile every Clerk account in the background so free users and users
  // created before the webhook integration are visible to admins immediately.
  runClerkDirectoryBackfill().catch((err) => {
    logger.warn({ err }, "Clerk directory backfill encountered an unexpected error");
  });

  // Run Stripe backfill in the background so it never blocks cold-start time.
  // Errors are caught and logged inside the function; this is fire-and-forget.
  runStripeBackfillInBackground().catch((err) => {
    logger.warn({ err }, "Stripe background backfill encountered an unexpected error");
  });
});
