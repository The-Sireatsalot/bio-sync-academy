// ─── Med Math Answer Verifier ────────────────────────────────────────────────
// verifyAnswer() is the single source of truth for grading a student's answer.
// All surfaces (standalone drill, pathway stone, NCLEX integration) must call
// this function — never re-implement grading logic elsewhere.

import type { MedMathProblem, MedMathRoundingRule } from "./types";

/**
 * Apply the problem's rounding rule to normalise a student's raw numeric input.
 * "whole" → rounds to nearest integer
 * "one_decimal" → rounds to one decimal place
 * "two_decimal" → rounds to two decimal places
 * null / anything else → returns the value unchanged
 */
function applyRounding(value: number, rule: MedMathRoundingRule | null): number {
  if (rule === "whole") return Math.round(value);
  if (rule === "one_decimal") return Math.round(value * 10) / 10;
  if (rule === "two_decimal") return Math.round(value * 100) / 100;
  // null → no rounding; compare the raw student answer as-is
  return value;
}

export interface VerifyResult {
  correct: boolean;
  /** Numeric value or MCQ string */
  correctAnswer: number | string;
  unit: string | null;
  tolerance: number;
  /** Absolute delta between rounded student answer and correct answer (null for MCQ). */
  delta: number | null;
}

/**
 * Grade a student's answer against the problem definition.
 *
 * @param problem - The canonical problem object from the engine.
 * @param studentAnswer - Raw answer: a number / numeric string for numeric
 *   problems, or the option string for multiple-choice problems.
 */
export function verifyAnswer(
  problem: MedMathProblem,
  studentAnswer: string | number,
): VerifyResult {
  if (problem.answerType === "multiple_choice") {
    const given = String(studentAnswer).trim();
    const expected = (problem.correctOption ?? "").trim();
    return {
      correct: given === expected,
      correctAnswer: expected,
      unit: null,
      tolerance: 0,
      delta: null,
    };
  }

  // ── Numeric answer ────────────────────────────────────────────────────────
  const numGiven =
    typeof studentAnswer === "number"
      ? studentAnswer
      : parseFloat(String(studentAnswer));

  // Unparseable input is always wrong
  if (isNaN(numGiven)) {
    return {
      correct: false,
      correctAnswer: problem.answer ?? 0,
      unit: problem.unit,
      tolerance: problem.tolerance,
      delta: null,
    };
  }

  const rounded = applyRounding(numGiven, problem.roundingRule);
  const correctAnswer = problem.answer ?? 0;
  const delta = Math.abs(rounded - correctAnswer);
  const correct = delta <= problem.tolerance;

  return { correct, correctAnswer, unit: problem.unit, tolerance: problem.tolerance, delta };
}
