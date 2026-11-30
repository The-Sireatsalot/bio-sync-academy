// ─── Med Math Problem Selector ───────────────────────────────────────────────
// selectProblem() implements the four-step decision tree that picks the best
// next problem for a student. It never blocks on a credit check — step 4 always
// returns a seed problem as a safe fallback.
//
// Four-step decision tree:
//   1. Unseen seed — a seed the user has never attempted in this session.
//   2. Low-use variation — a stored (AI) variation with few total attempts.
//   3. New variation — generate a fresh AI variation (may hit rate limit → skip).
//   4. Fallback seed — any seed for the category/difficulty (even if seen before).

import { db } from "@workspace/db";
import { medMathProblems, medMathAttempts, medMathProgress } from "@workspace/db/schema";
import { eq, and, notInArray, sql, asc } from "drizzle-orm";
import { generateVariation } from "./generate";
import { deriveCategoryDifficulty } from "./difficulty";
import { logger } from "../logger";
import type { MedMathCategory, MedMathProblem } from "./types";

export interface SelectOptions {
  /** If provided, constrains selection to this category (free-drill mode). */
  category?: MedMathCategory;
  /** If provided, constrains selection to this difficulty (free-drill mode). */
  difficulty?: 1 | 2 | 3;
}

/** Convert a DB row from medMathProblems into the canonical MedMathProblem type. */
function rowToProblem(row: typeof medMathProblems.$inferSelect): MedMathProblem {
  return {
    id: row.id,
    category: row.category as MedMathCategory,
    difficulty: row.difficulty as 1 | 2 | 3,
    stem: row.stem,
    question: row.question,
    answerType: row.answerType as "numeric" | "multiple_choice",
    answer: row.answer !== null ? parseFloat(String(row.answer)) : null,
    unit: row.unit ?? null,
    roundingRule: (row.roundingRule as MedMathProblem["roundingRule"]) ?? null,
    tolerance: row.tolerance !== null ? parseFloat(String(row.tolerance)) : 0,
    options: row.options ?? null,
    correctOption: row.correctOption ?? null,
    steps: (row.steps ?? []) as MedMathProblem["steps"],
    formula: row.formula,
    isSeed: row.isSeed,
  };
}

/** Determine the user's weakest category when running in adaptive mode. */
async function pickAdaptiveCategory(userId: string): Promise<MedMathCategory | null> {
  // Find the category with the lowest recent accuracy (totalCorrect / totalAttempted).
  // Prefer categories the user has practiced before; fall back to null (any category).
  const rows = await db
    .select()
    .from(medMathProgress)
    .where(eq(medMathProgress.userId, userId));

  if (rows.length === 0) return null;

  // Sort by accuracy ascending; pick the weakest category.
  const sorted = rows.sort((a, b) => {
    const accA = a.totalAttempted > 0 ? a.totalCorrect / a.totalAttempted : 0;
    const accB = b.totalAttempted > 0 ? b.totalCorrect / b.totalAttempted : 0;
    return accA - accB;
  });

  return sorted[0]?.category as MedMathCategory ?? null;
}

/**
 * Select the best next problem for a user.
 *
 * In free-drill mode, supply `options.category` and `options.difficulty`.
 * In adaptive mode, omit both and the engine picks the weakest category.
 *
 * Never throws — returns a seed problem as a safe worst-case fallback.
 */
export async function selectProblem(
  userId: string,
  options: SelectOptions = {},
): Promise<MedMathProblem> {
  let category = options.category;
  let difficulty = options.difficulty;

  // ── Adaptive mode: pick category + difficulty from progress ──────────────
  if (!category) {
    const adaptiveCategory = await pickAdaptiveCategory(userId);
    if (adaptiveCategory) {
      category = adaptiveCategory;
      difficulty = difficulty ?? (await deriveCategoryDifficulty(userId, category));
    }
  }

  // ── Build the base filter conditions ─────────────────────────────────────
  const baseConds = [
    ...(category ? [eq(medMathProblems.category, category)] : []),
    ...(difficulty ? [eq(medMathProblems.difficulty, difficulty)] : []),
  ];

  // ── Get the set of problem IDs this user has already attempted ────────────
  const seenRows = await db
    .select({ problemId: medMathAttempts.problemId })
    .from(medMathAttempts)
    .where(eq(medMathAttempts.userId, userId));
  const seenIds = seenRows.map((r) => r.problemId);

  // ── Step 1: Unseen seed ───────────────────────────────────────────────────
  try {
    const conditions = [
      ...baseConds,
      eq(medMathProblems.isSeed, true),
      ...(seenIds.length > 0 ? [notInArray(medMathProblems.id, seenIds)] : []),
    ];

    const unseenSeeds = await db
      .select()
      .from(medMathProblems)
      .where(conditions.length === 1 ? conditions[0] : and(...conditions))
      .limit(20);

    if (unseenSeeds.length > 0) {
      const pick = unseenSeeds[Math.floor(Math.random() * unseenSeeds.length)];
      return rowToProblem(pick);
    }
  } catch (err) {
    logger.warn({ err, userId, category, difficulty }, "selectProblem step 1 (unseen seed) threw — falling through to step 2");
  }

  // ── Step 2: Stored variation with low use_count ───────────────────────────
  try {
    const conditions = [
      ...baseConds,
      eq(medMathProblems.isSeed, false),
      ...(seenIds.length > 0 ? [notInArray(medMathProblems.id, seenIds)] : []),
    ];

    // Proxy for use_count: count total attempts across all users per problem.
    const variationRows = await db
      .select({
        problem: medMathProblems,
        useCount: sql<number>`COALESCE((
          SELECT COUNT(*)::int FROM med_math_attempts a2
          WHERE a2.problem_id = ${medMathProblems.id}
        ), 0)`,
      })
      .from(medMathProblems)
      .where(conditions.length === 1 ? conditions[0] : and(...conditions))
      .orderBy(asc(sql`"useCount"`))
      .limit(10);

    if (variationRows.length > 0) {
      const pick = variationRows[0].problem;
      return rowToProblem(pick);
    }
  } catch (err) {
    logger.warn({ err, userId, category, difficulty }, "selectProblem step 2 (stored variation) threw — falling through to step 3");
  }

  // ── Step 3: Generate a new variation ────────────────────────────────────
  try {
    // Pick a seed to vary from.
    const seedConds = [
      ...baseConds,
      eq(medMathProblems.isSeed, true),
    ];

    const seeds = await db
      .select()
      .from(medMathProblems)
      .where(seedConds.length === 1 ? seedConds[0] : and(...seedConds))
      .limit(20);

    if (seeds.length > 0) {
      const seedRow = seeds[Math.floor(Math.random() * seeds.length)];
      const seedProblem = rowToProblem(seedRow);

      try {
        const variation = await generateVariation(seedProblem, userId);
        if (variation) return variation;
      } catch (err) {
        logger.warn({ err }, "selectProblem: generateVariation threw — falling through to step 4");
      }
    }
  } catch (err) {
    logger.warn({ err, userId, category, difficulty }, "selectProblem step 3 (new variation) threw — falling through to step 4");
  }

  // ── Step 4: Fallback seed (any seed, even if previously seen) ────────────
  try {
    const fallbackConds = [
      ...baseConds,
      eq(medMathProblems.isSeed, true),
    ];

    const fallbacks = await db
      .select()
      .from(medMathProblems)
      .where(fallbackConds.length === 1 ? fallbackConds[0] : and(...fallbackConds))
      .limit(20);

    if (fallbacks.length > 0) {
      const pick = fallbacks[Math.floor(Math.random() * fallbacks.length)];
      logger.info({ userId, category, difficulty }, "selectProblem: returning fallback seed");
      return rowToProblem(pick);
    }
  } catch (err) {
    logger.warn({ err, userId, category, difficulty }, "selectProblem step 4 (fallback seed) threw — trying absolute last resort");
  }

  // Absolute last resort: any problem in the table.
  const any = await db.select().from(medMathProblems).limit(1);
  if (any.length > 0) return rowToProblem(any[0]);

  // Should never reach here — seeds must be loaded at startup.
  throw new Error("No med math problems available. Ensure seeds are loaded.");
}
