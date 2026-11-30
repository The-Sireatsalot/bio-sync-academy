// ─── Med Math API Routes ─────────────────────────────────────────────────────
//
// GET  /api/med-math/problem   → select next problem for the student
// POST /api/med-math/attempt   → grade + record an attempt
// GET  /api/med-math/progress  → per-category stats for the student

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { medMathProgress, medMathProblems, medMathAttempts } from "@workspace/db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { getAuthUserId } from "../lib/auth";
import { verifyAnswer } from "../lib/medMath/verify";
import { selectProblem } from "../lib/medMath/select";
import { recordAttempt } from "../lib/medMath/record";
import { getRecentAttemptData, applyDifficultyRules } from "../lib/medMath/difficulty";
import { logger } from "../lib/logger";
import type { MedMathCategory, MedMathProblem } from "../lib/medMath/types";

const router = Router();

const VALID_CATEGORIES: MedMathCategory[] = [
  "iv_rate",
  "infusion_time",
  "dosage_weight",
  "concentration",
  "pediatric",
  "unit_conversion",
  "safe_range",
];

function isValidCategory(v: unknown): v is MedMathCategory {
  return typeof v === "string" && VALID_CATEGORIES.includes(v as MedMathCategory);
}

function isValidDifficulty(v: unknown): v is 1 | 2 | 3 {
  return v === 1 || v === 2 || v === 3;
}

/** Strip sensitive fields (answer, correctOption) before returning a problem to
 * the client. The grading happens server-side via POST /attempt. */
function sanitizeProblem(p: MedMathProblem): Omit<MedMathProblem, "answer" | "correctOption"> & {
  answer: null;
  correctOption: null;
} {
  return {
    ...p,
    // Always omit the answer — the client learns it only after submitting.
    answer: null,
    correctOption: null,
  };
}

// ─── GET /med-math/problem ───────────────────────────────────────────────────
// Returns the next problem for the student.
//
// Query params (free-drill mode):
//   ?category=iv_rate&difficulty=2
//
// When params are omitted the engine runs in adaptive mode and picks the
// weakest category from the student's progress record.
//
// The answer is never included in the response — submit to POST /attempt to
// receive grading and the worked solution.

router.get("/med-math/problem", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { category, difficulty } = req.query;
  const parsedDifficulty = difficulty !== undefined ? Number(difficulty) : undefined;

  if (category !== undefined && !isValidCategory(category)) {
    res.status(400).json({ error: "Invalid category", validCategories: VALID_CATEGORIES });
    return;
  }

  if (parsedDifficulty !== undefined && !isValidDifficulty(parsedDifficulty)) {
    res.status(400).json({ error: "difficulty must be 1, 2, or 3" });
    return;
  }

  try {
    const problem = await selectProblem(userId, {
      category: category as MedMathCategory | undefined,
      difficulty: parsedDifficulty as 1 | 2 | 3 | undefined,
    });
    res.json(sanitizeProblem(problem));
  } catch (err) {
    logger.error(
      { err, stack: err instanceof Error ? err.stack : undefined, userId, category, difficulty: parsedDifficulty },
      "GET /med-math/problem: selectProblem failed",
    );
    res.status(500).json({ error: "Failed to select a problem" });
  }
});

// ─── POST /med-math/attempt ──────────────────────────────────────────────────
// Accepts the student's answer, grades it server-side, records the attempt,
// updates progress, and returns grading details with the worked solution.
//
// Body: { problemId: string, answerGiven: string | number, timeTakenMs?: number, surface?: string }
//
// Returns: { correct, correctAnswer, delta, steps, difficultyChanged, newDifficulty }

router.post("/med-math/attempt", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { problemId, answerGiven, timeTakenMs } = req.body ?? {};

  if (typeof problemId !== "string" || !problemId) {
    res.status(400).json({ error: "problemId (string) is required" });
    return;
  }
  if (answerGiven === undefined || answerGiven === null) {
    res.status(400).json({ error: "answerGiven is required" });
    return;
  }

  // ── Look up the problem from the DB ──────────────────────────────────────
  const [problemRow] = await db
    .select()
    .from(medMathProblems)
    .where(eq(medMathProblems.id, problemId))
    .limit(1);

  if (!problemRow) {
    res.status(404).json({ error: "problem-not-found" });
    return;
  }

  const problem: MedMathProblem = {
    id: problemRow.id,
    category: problemRow.category as MedMathCategory,
    difficulty: problemRow.difficulty as 1 | 2 | 3,
    stem: problemRow.stem,
    question: problemRow.question,
    answerType: problemRow.answerType as "numeric" | "multiple_choice",
    answer: problemRow.answer !== null ? parseFloat(String(problemRow.answer)) : null,
    unit: problemRow.unit ?? null,
    roundingRule: (problemRow.roundingRule as MedMathProblem["roundingRule"]) ?? null,
    tolerance: problemRow.tolerance !== null ? parseFloat(String(problemRow.tolerance)) : 0,
    options: problemRow.options ?? null,
    correctOption: problemRow.correctOption ?? null,
    steps: (problemRow.steps ?? []) as MedMathProblem["steps"],
    formula: problemRow.formula,
    isSeed: problemRow.isSeed,
  };

  // ── Grade the answer ──────────────────────────────────────────────────────
  const gradeResult = verifyAnswer(problem, answerGiven);

  // ── Record the attempt and get difficulty update ──────────────────────────
  let recordResult;
  try {
    recordResult = await recordAttempt({
      userId,
      problemId,
      category: problem.category,
      submittedAnswer: String(answerGiven),
      isCorrect: gradeResult.correct,
      timeTakenMs: typeof timeTakenMs === "number" ? timeTakenMs : null,
    });
  } catch (err) {
    logger.error({ err, userId, problemId }, "POST /med-math/attempt: recordAttempt failed");
    // Still return the grade even if recording fails.
    recordResult = {
      accuracyLast10: 0,
      totalAttempts: 0,
      currentDifficulty: problem.difficulty,
      difficultyChanged: false,
      newDifficulty: problem.difficulty,
    };
  }

  res.json({
    correct: gradeResult.correct,
    correctAnswer: gradeResult.correctAnswer,
    unit: gradeResult.unit,
    delta: gradeResult.delta,
    steps: problem.steps,
    difficultyChanged: recordResult.difficultyChanged,
    newDifficulty: recordResult.newDifficulty,
  });
});

// ─── GET /med-math/progress ──────────────────────────────────────────────────
// Returns the student's per-category stats.
//
// Response: Array of {
//   category, currentDifficulty, accuracyLast10, totalAttempts, lastPracticedAt
// }

router.get("/med-math/progress", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    // Fetch all progress rows for this user.
    const progressRows = await db
      .select()
      .from(medMathProgress)
      .where(eq(medMathProgress.userId, userId));

    // Compute accuracyLast10 and currentDifficulty per category using the
    // canonical difficulty policy so results are consistent with recordAttempt
    // and selectProblem.
    const result = await Promise.all(
      progressRows.map(async (row) => {
        const { results, currentDifficulty: baseDifficulty } = await getRecentAttemptData(
          userId,
          row.category as MedMathCategory,
          10,
        );

        const accuracyLast10 =
          results.length > 0
            ? results.filter(Boolean).length / results.length
            : null;

        const currentDifficulty = applyDifficultyRules(results, baseDifficulty);

        return {
          category: row.category as MedMathCategory,
          currentDifficulty,
          accuracyLast10,
          totalAttempts: row.totalAttempted,
          lastPracticedAt: row.lastAttemptedAt?.toISOString() ?? null,
        };
      }),
    );

    res.json(result);
  } catch (err) {
    logger.error({ err, userId }, "GET /med-math/progress: failed");
    res.status(500).json({ error: "Failed to load progress" });
  }
});

export default router;
