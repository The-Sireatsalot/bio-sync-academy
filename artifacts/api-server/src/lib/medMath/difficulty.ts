// ─── Canonical difficulty policy for med math ────────────────────────────────
// All three surfaces (selectProblem, recordAttempt, GET /progress) must use
// these functions so difficulty derivation is consistent end-to-end.

import { db } from "@workspace/db";
import { medMathAttempts, medMathProblems } from "@workspace/db/schema";
import { eq, and, desc } from "drizzle-orm";
import type { MedMathCategory } from "./types";

/** Difficulty is always in the range [1, 3]. */
export function clampDifficulty(n: number): 1 | 2 | 3 {
  return Math.max(1, Math.min(3, n)) as 1 | 2 | 3;
}

/**
 * Canonical difficulty-adjustment rule:
 *   - Requires at least `minSamples` (default 5) attempts to act.
 *   - ≥ 80% correct → promote one level.
 *   - ≤ 40% correct → demote one level.
 *   - Otherwise → hold.
 *
 * @param recentResults   Array of isCorrect booleans (newest first).
 * @param currentDifficulty  The difficulty level currently assigned for the category.
 * @param minSamples      Minimum number of results needed to adjust (default 5).
 */
export function applyDifficultyRules(
  recentResults: boolean[],
  currentDifficulty: 1 | 2 | 3,
  minSamples = 5,
): 1 | 2 | 3 {
  if (recentResults.length < minSamples) return currentDifficulty;
  const accuracy = recentResults.filter(Boolean).length / recentResults.length;
  if (accuracy >= 0.8) return clampDifficulty(currentDifficulty + 1);
  if (accuracy <= 0.4) return clampDifficulty(currentDifficulty - 1);
  return currentDifficulty;
}

/**
 * Fetch the last N attempts for a user × category, returning `isCorrect` booleans
 * (newest first) and the difficulty of the most recently attempted problem.
 *
 * The most-recently-attempted problem difficulty is used as the "current"
 * difficulty baseline. It gives a stable anchor even without a persisted
 * currentDifficulty column.
 */
export async function getRecentAttemptData(
  userId: string,
  category: MedMathCategory,
  limit = 10,
): Promise<{ results: boolean[]; currentDifficulty: 1 | 2 | 3 }> {
  const rows = await db
    .select({
      isCorrect: medMathAttempts.isCorrect,
      difficulty: medMathProblems.difficulty,
    })
    .from(medMathAttempts)
    .innerJoin(medMathProblems, eq(medMathAttempts.problemId, medMathProblems.id))
    .where(
      and(
        eq(medMathAttempts.userId, userId),
        eq(medMathProblems.category, category),
      ),
    )
    .orderBy(desc(medMathAttempts.createdAt))
    .limit(limit);

  if (rows.length === 0) {
    return { results: [], currentDifficulty: 1 };
  }

  const currentDifficulty = clampDifficulty(rows[0].difficulty ?? 1);
  return {
    results: rows.map((r) => r.isCorrect),
    currentDifficulty,
  };
}

/**
 * Convenience function: derive the difficulty a student should be working at
 * for a given category, based on their recent attempt history.
 */
export async function deriveCategoryDifficulty(
  userId: string,
  category: MedMathCategory,
): Promise<1 | 2 | 3> {
  const { results, currentDifficulty } = await getRecentAttemptData(userId, category);
  return applyDifficultyRules(results, currentDifficulty);
}
