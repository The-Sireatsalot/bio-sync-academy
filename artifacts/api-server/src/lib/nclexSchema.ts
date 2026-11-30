import { logger } from "./logger";

type DatabasePool = {
  query: (sql: string) => Promise<unknown>;
};

/**
 * NCLEX generation tables are used by routes that may be reached immediately
 * after a deployment. Keep this additive and idempotent so it repairs fresh
 * and older databases without touching existing rows.
 */
export async function initNclexTables(databasePool: DatabasePool): Promise<void> {
  if (!process.env.DATABASE_URL) return;

  try {
    await databasePool.query(`
      CREATE TABLE IF NOT EXISTS nclex_file_generations (
        id                 text PRIMARY KEY,
        user_id            text NOT NULL,
        status             text NOT NULL DEFAULT 'queued',
        progress           integer NOT NULL DEFAULT 0,
        requested_count    integer NOT NULL DEFAULT 0,
        added_count        integer NOT NULL DEFAULT 0,
        added_question_ids jsonb,
        error              text,
        created_at         timestamptz NOT NULL DEFAULT now(),
        updated_at         timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS nclex_generated_questions (
        id              text PRIMARY KEY,
        user_id         text NOT NULL,
        question_data   jsonb NOT NULL,
        source_file_ids text[],
        created_at      timestamptz NOT NULL DEFAULT now()
      );

      ALTER TABLE nclex_file_generations
        ADD COLUMN IF NOT EXISTS added_question_ids jsonb;
      ALTER TABLE nclex_generated_questions
        ADD COLUMN IF NOT EXISTS source_file_ids text[];
    `);
    logger.info("NCLEX generated-question schema ready");
  } catch (err: any) {
    // Startup must remain available; the practice route has its own safe
    // fallback when generated-question storage cannot be queried.
    logger.warn(
      { err: err?.message ?? "unknown error" },
      "NCLEX generated-question schema init failed (non-fatal)",
    );
  }
}