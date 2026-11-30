import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";
import { db } from "@workspace/db";
import { medMathProblems } from "@workspace/db/schema";
import { sql } from "drizzle-orm";
import { logger } from "../logger";
import type { MedMathProblem } from "./types";

/** Raw shape from the JSON file (camelCase, matches MedMathProblem). */
interface SeedProblem {
  id: string;
  category: string;
  difficulty: number;
  stem: string;
  question: string;
  answer_type: string;
  answer: number | null;
  unit: string | null;
  rounding_rule: string | null;
  tolerance: number;
  options: string[] | null;
  correct_option: string | null;
  steps: Array<{ label: string; description: string; calculation: string; result: string }>;
  formula: string;
  is_seed: boolean;
}

/**
 * Loads the curated seed problem bank into `med_math_problems` on first run.
 * Runs only when the table has zero seed rows — idempotent and safe to call
 * at every server startup.
 */
export async function loadMedMathSeeds(): Promise<void> {
  try {
    // Count existing seed rows (quick check before doing anything expensive).
    const result = await db.execute(
      sql`SELECT COUNT(*)::text AS count FROM med_math_problems WHERE is_seed = TRUE`
    );
    const count = (result.rows[0] as { count: string }).count;

    if (parseInt(count, 10) > 0) {
      logger.info({ existingSeedCount: parseInt(count, 10) }, "Med math seeds already loaded — skipping");
      return;
    }

    // Resolve relative to this source file so the path is correct regardless
    // of the working directory (dev vs. production on Replit autoscale).
    //
    // Two candidates handle both runtime contexts:
    //   - Production flat bundle: dist/index.mjs → "../data" = api-server/data/
    //   - Dev/test source files:  src/lib/medMath/seedLoader.ts → "../../../data" = api-server/data/
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const SEED_CANDIDATES = [
      path.resolve(__dirname, "../data/medMathSeeds.json"),        // production (flat bundle)
      path.resolve(__dirname, "../../../data/medMathSeeds.json"),  // dev/test (source tree)
    ];
    const seedPath = SEED_CANDIDATES.find((p) => fs.existsSync(p)) ?? SEED_CANDIDATES[0];

    if (!fs.existsSync(seedPath)) {
      logger.warn({ seedPath }, "medMathSeeds.json not found — skipping seed load");
      return;
    }

    const raw: SeedProblem[] = JSON.parse(fs.readFileSync(seedPath, "utf-8"));

    if (!Array.isArray(raw) || raw.length === 0) {
      logger.warn("medMathSeeds.json is empty or malformed — skipping");
      return;
    }

    logger.info({ problemCount: raw.length }, "Loading med math seed problems…");

    // Upsert in batches of 50 to avoid parameter limits.
    const BATCH_SIZE = 50;
    let inserted = 0;

    for (let i = 0; i < raw.length; i += BATCH_SIZE) {
      const batch = raw.slice(i, i + BATCH_SIZE);

      await db
        .insert(medMathProblems)
        .values(
          batch.map((p) => ({
            id: p.id,
            category: p.category,
            difficulty: p.difficulty,
            stem: p.stem,
            question: p.question,
            answerType: p.answer_type,
            answer: p.answer !== null ? String(p.answer) : null,
            unit: p.unit ?? null,
            roundingRule: p.rounding_rule ?? null,
            tolerance: p.tolerance !== undefined ? String(p.tolerance) : "0",
            options: p.options ?? null,
            correctOption: p.correct_option ?? null,
            steps: p.steps,
            formula: p.formula,
            isSeed: true,
          })),
        )
        .onConflictDoNothing(); // Skip if already present (keyed on id).

      inserted += batch.length;
      logger.info({ inserted }, "Med math seed batch written");
    }

    logger.info({ inserted }, "Med math seeds loaded successfully");
  } catch (err) {
    // Non-fatal: server should still start even if seed load fails.
    logger.error({ err }, "Failed to load med math seeds — server will continue without them");
  }
}
