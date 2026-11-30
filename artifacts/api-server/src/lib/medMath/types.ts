// ─── Canonical Med Math types ───────────────────────────────────────────────
// These are the domain types used across the med math engine, API routes,
// and frontend. Do not import from db schema directly in route handlers —
// use these types instead.

export type MedMathCategory =
  | "iv_rate"
  | "infusion_time"
  | "dosage_weight"
  | "concentration"
  | "pediatric"
  | "unit_conversion"
  | "safe_range";

export type MedMathAnswerType = "numeric" | "multiple_choice";

export type MedMathRoundingRule = "whole" | "one_decimal" | "two_decimal";

/** One step in a worked solution. */
export interface MedMathStep {
  label: string;        // e.g. "Step 1"
  description: string;  // what the student should do
  calculation: string;  // the math expression as a string
  result: string;       // the result with units
}

/** A single med math problem (canonical shape used by engine + API). */
export interface MedMathProblem {
  id: string;
  category: MedMathCategory;
  difficulty: 1 | 2 | 3;
  /** Clinical scenario that provides patient context. */
  stem: string;
  question: string;
  answerType: MedMathAnswerType;
  /** Numeric answer (null for multiple_choice problems). */
  answer: number | null;
  unit: string | null;
  roundingRule: MedMathRoundingRule | null;
  /** Acceptable delta from the correct answer (for numeric grading). */
  tolerance: number;
  /** MCQ option strings. */
  options: string[] | null;
  /** Correct option string (for MCQ). */
  correctOption: string | null;
  steps: MedMathStep[];
  formula: string;
  isSeed: boolean;
}

/** A single student attempt at a problem. */
export interface MedMathAttempt {
  id: string;
  userId: string;
  problemId: string;
  submittedAnswer: string;
  isCorrect: boolean;
  timeTakenSeconds: number | null;
  createdAt: string;
}

/** Per-category progress summary for a student. */
export interface MedMathProgress {
  id: string;
  userId: string;
  category: MedMathCategory;
  totalAttempted: number;
  totalCorrect: number;
  lastAttemptedAt: string | null;
  updatedAt: string;
}

/** Grading result returned by the engine. */
export interface MedMathGradeResult {
  isCorrect: boolean;
  correctAnswer: number | string;
  unit: string | null;
  tolerance: number;
  steps: MedMathStep[];
}
