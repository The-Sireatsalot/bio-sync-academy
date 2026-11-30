import { logger } from "./logger";

type DatabasePool = {
  query: (sql: string) => Promise<unknown>;
};

/**
 * The pathway_generations table backs async pathway-generation job status.
 * Keep this additive and idempotent so it repairs fresh and older databases
 * without touching existing rows, matching the nclex_file_generations /
 * med_math_* bootstrap pattern used elsewhere at startup.
 */
export async function initPathwayGenerationTables(databasePool: DatabasePool): Promise<void> {
  if (!process.env.DATABASE_URL) return;

  try {
    await databasePool.query(`
      CREATE TABLE IF NOT EXISTS pathway_generations (
        id                      text PRIMARY KEY,
        user_id                 text NOT NULL,
        status                  text NOT NULL DEFAULT 'queued',
        progress                integer NOT NULL DEFAULT 0,
        title                   text NOT NULL,
        subject                 text,
        file_ids                jsonb,
        file_names              jsonb,
        target_pathway_id       text,
        pathway_id              text,
        generate_extra_practice boolean NOT NULL DEFAULT false,
        credits_charged         integer NOT NULL DEFAULT 0,
        refunded                boolean NOT NULL DEFAULT false,
        error                   text,
        created_at              timestamptz NOT NULL DEFAULT now(),
        updated_at              timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS pathway_generations_user_idx ON pathway_generations (user_id);
      -- Enforces at-most-one refund per generation job: refundPathwayGenerationCredits'
      -- INSERT ... WHERE NOT EXISTS is only race-free because a concurrent/retried call
      -- for the same genId conflicts here and is skipped, instead of double-crediting.
      CREATE UNIQUE INDEX IF NOT EXISTS credit_tx_refund_pathway_gen_unique
        ON credit_transactions (user_id, (metadata->>'genId'))
        WHERE type = 'refund_pathway_gen';
    `);
    logger.info("Pathway generation schema ready");
  } catch (err: any) {
    // Startup must remain available; the routes themselves will surface a
    // clear error if the table genuinely cannot be reached.
    logger.warn(
      { err: err?.message ?? "unknown error" },
      "Pathway generation schema init failed (non-fatal)",
    );
  }
}
