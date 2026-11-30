// ─── Med Math Attempt Recorder ───────────────────────────────────────────────
// recordAttempt() writes the attempt, recomputes the last-10 accuracy for the
// user × category, applies the canonical difficulty adjustment rules, and
// upserts progress. Difficulty derivation uses the shared policy from
// difficulty.ts so it is consistent with selectProblem and GET /progress.

import { db } from "@workspace/db";
import { medMathAttempts, medMathProgress } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { logger } from "../logger";
import { getRecentAttemptData, applyDifficultyRules } from "./difficulty";
import type { MedMathCategory } from "./types";

export interface RecordAttemptInput {
  userId: string;
  problemId: string;
  category: MedMathCategory;
  /** The raw string the student submitted (for storage). */
  submittedAnswer: string;
  isCorrect: boolean;
  /** Milliseconds taken; converted to seconds for storage. */
  timeTakenMs?: number | null;
}

export interface RecordAttemptResult {
  /** Fraction correct across the last 10 attempts (0–1). */
  accuracyLast10: number | null;
  totalAttempts: number;
  /** Difficulty level after this attempt's adjustment. */
  newDifficulty: 1 | 2 | 3;
  difficultyChanged: boolean;
}

/**
 * Record a student attempt, update progress, and return difficulty adjustment.
 *
 * Difficulty is derived via the canonical policy in difficulty.ts:
 *   - ≥ 80% in last 10 → promote one level
 *   - ≤ 40% in last 10 → demote one level
 *   - otherwise → hold
 * Requires at least 5 attempts before any adjustment is made.
 */
export async function recordAttempt(input: RecordAttemptInput): Promise<RecordAttemptResult> {
  const { userId, problemId, category, submittedAnswer, isCorrect, timeTakenMs } = input;

  const timeTakenSeconds =
    timeTakenMs != null ? Math.round(timeTakenMs / 1000) : null;

  // ── 1. Write the attempt row ──────────────────────────────────────────────
  await db.insert(medMathAttempts).values({
    userId,
    problemId,
    submittedAnswer,
    isCorrect,
    timeTakenSeconds,
  });

  // ── 2. Fetch the last 10 attempts (now including the one just written) ────
  // getRecentAttemptData joins through medMathProblems so it only returns
  // attempts for problems in this category.
  const { results, currentDifficulty } = await getRecentAttemptData(userId, category, 10);

  const accuracyLast10 = results.length > 0
    ? results.filter(Boolean).length / results.length
    : null;

  // ── 3. Apply canonical difficulty rules ───────────────────────────────────
  const newDifficulty = applyDifficultyRules(results, currentDifficulty);
  const difficultyChanged = newDifficulty !== currentDifficulty;

  // ── 4. Upsert med_math_progress ───────────────────────────────────────────
  try {
    const [existing] = await db
      .select()
      .from(medMathProgress)
      .where(and(eq(medMathProgress.userId, userId), eq(medMathProgress.category, category)))
      .limit(1);

    if (existing) {
      await db
        .update(medMathProgress)
        .set({
          totalAttempted: existing.totalAttempted + 1,
          totalCorrect: existing.totalCorrect + (isCorrect ? 1 : 0),
          lastAttemptedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(medMathProgress.userId, userId), eq(medMathProgress.category, category)));
    } else {
      await db.insert(medMathProgress).values({
        userId,
        category,
        totalAttempted: 1,
        totalCorrect: isCorrect ? 1 : 0,
        lastAttemptedAt: new Date(),
        updatedAt: new Date(),
      });
    }
  } catch (err) {
    logger.error({ err, userId, category }, "recordAttempt: failed to upsert progress");
    // Non-fatal — attempt is still recorded.
  }

  const totalAttempts = results.length; // length of last-10 window (not total ever)

  return { accuracyLast10, totalAttempts, newDifficulty, difficultyChanged };
}
