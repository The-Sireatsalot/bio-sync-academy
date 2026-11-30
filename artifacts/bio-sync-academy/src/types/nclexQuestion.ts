// Unified NGN (Next Generation NCLEX) question schema — mirrors
// artifacts/api-server/src/lib/nclexTypes.ts. Kept in sync manually since this
// app does not run its NCLEX routes through the OpenAPI codegen pipeline.
//
// NOTE: answer-key fields (correct, correctOrder, correctRegionId, and nested
// blank/part correct) are marked optional because the server strips them from
// the question payload before delivery. They are only present in the grading
// response (correctAnswer / subResults). Rationale is NOT stripped — it is
// educational content displayed after answering, not an answer key.

export const NGN_QUESTION_TYPES = [
  "multiple-choice",
  "select-all",
  "bow-tie",
  "cloze",
  "drag-drop",
  "trend",
  "hotspot",
  "case-study",
  "med_math",
] as const;

export type NgnQuestionType = (typeof NGN_QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABELS: Record<NgnQuestionType, string> = {
  "multiple-choice": "Multiple Choice",
  "select-all": "Select All That Apply",
  "bow-tie": "Bow-Tie",
  cloze: "Cloze / Drop-Down",
  "drag-drop": "Drag & Drop",
  trend: "Trend",
  hotspot: "Hotspot",
  "case-study": "Case Study",
  med_math: "Med Math",
};

export interface MultipleChoiceQuestion {
  id: string;
  type: "multiple-choice";
  category: string;
  difficulty: string;
  stem: string;
  options: string[];
  /** Stripped before delivery; only present in grading response. */
  correct?: string;
  /** Always present — educational content shown after answering. */
  rationale: string;
}

export interface SelectAllQuestion {
  id: string;
  type: "select-all";
  category: string;
  difficulty: string;
  stem: string;
  options: string[];
  /** Stripped before delivery; only present in grading response. */
  correct?: string[];
  /** Always present — educational content shown after answering. */
  rationale: string;
}

export interface BowTiePart {
  options: string[];
  /** Stripped before delivery; only present in grading response. */
  correct?: string[];
  pick: number;
}

export interface BowTieQuestion {
  id: string;
  type: "bow-tie";
  category: string;
  difficulty: string;
  stem: string;
  bowTie: {
    conditions: BowTiePart;
    action: BowTiePart;
    parameters: BowTiePart;
  };
  /** Always present — educational content shown after answering. */
  rationale: string;
}

export interface ClozeBlank {
  id: string;
  choices: string[];
  /** Stripped before delivery; only present in grading response. */
  correct?: string;
}

export interface ClozeQuestion {
  id: string;
  type: "cloze";
  category: string;
  difficulty: string;
  stem: string;
  cloze: {
    template: string;
    blanks: ClozeBlank[];
  };
  /** Always present — educational content shown after answering. */
  rationale: string;
}

export interface DragDropQuestion {
  id: string;
  type: "drag-drop";
  category: string;
  difficulty: string;
  stem: string;
  dragDrop: {
    items: { id: string; text: string }[];
    /** Stripped before delivery; only present in grading response. */
    correctOrder?: string[];
  };
  /** Always present — educational content shown after answering. */
  rationale: string;
}

export interface TrendQuestion {
  id: string;
  type: "trend";
  category: string;
  difficulty: string;
  stem: string;
  trend: {
    metricLabel: string;
    unit: string;
    timeline: { time: string; value: number }[];
    options: string[];
    /** Stripped before delivery; only present in grading response. */
    correct?: string;
  };
  /** Always present — educational content shown after answering. */
  rationale: string;
}

export interface HotspotRegion {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface HotspotQuestion {
  id: string;
  type: "hotspot";
  category: string;
  difficulty: string;
  stem: string;
  hotspot: {
    diagramLabel: string;
    regions: HotspotRegion[];
    /** Stripped before delivery; only present in grading response. */
    correctRegionId?: string;
  };
  /** Always present — educational content shown after answering. */
  rationale: string;
}

export type CaseStudySubQuestion = MultipleChoiceQuestion | SelectAllQuestion;

export interface CaseStudyTab {
  id: string;
  title: string;
  content: string;
}

export interface CaseStudyQuestion {
  id: string;
  type: "case-study";
  category: string;
  difficulty: string;
  stem: string;
  caseStudy: {
    tabs: CaseStudyTab[];
    subQuestions: CaseStudySubQuestion[];
  };
  /** Always present — educational content shown after answering. */
  rationale: string;
}

export interface MedMathNclexStep {
  label: string;
  description: string;
  /** Correct calculation expression — only present after the session reveals. */
  calculation: string;
  /** Correct result with units — only present after the session reveals. */
  result: string;
}

export interface MedMathNclexQuestion {
  id: string;
  type: "med_math";
  category: string;
  difficulty: string;
  stem: string;
  question: string;
  formula: string;
  steps: MedMathNclexStep[];
  /** Stripped before delivery; only present in grading response. */
  answer?: number;
  unit: string;
  roundingRule: "whole" | "one_decimal" | "two_decimal";
  tolerance: number;
  rationale: string;
}

export type NclexQuestion = (
  | MultipleChoiceQuestion
  | SelectAllQuestion
  | BowTieQuestion
  | ClozeQuestion
  | DragDropQuestion
  | TrendQuestion
  | HotspotQuestion
  | CaseStudyQuestion
  | MedMathNclexQuestion
) & {
  /** Present on questions generated from uploaded files — powers the "From: <file>" pill. */
  sourceFileIds?: string[];
};

export interface QuestionAnswerResult {
  correct: boolean;
  summary: string;
  correctSummary?: string;
}

// CJMM = Clinical Judgment Measurement Model, NCSBN's 6-skill NGN framework.
export interface CjmmSkillBreakdown {
  skill: string;
  explanation: string;
}

export interface QuestionBreakdown {
  stem: string;
  specificPrompt: string;
  skills: CjmmSkillBreakdown[];
}

// ─── Exam Simulation ────────────────────────────────────────────────────────
// A simplified adaptive practice simulation — NOT the real NCSBN scoring
// engine. `endReason` explains why the exam stopped: the adaptive model
// reached confident separation from the passing standard, the question/time
// cap was hit, or the filtered question pool ran out of unseen questions.
export interface ExamCategoryBreakdown {
  category: string;
  correct: number;
  total: number;
  accuracy: number;
}

export interface ExamResult {
  passed: boolean;
  confidence: number;
  questionsAnswered: number;
  correctCount: number;
  timeUsedMs: number;
  endReason: "confidence" | "max-questions" | "time" | "pool-exhausted";
  categoryBreakdown: ExamCategoryBreakdown[];
}

export type ExamAnswerResponse =
  | { finished: false; question: NclexQuestion; questionNumber: number }
  | { finished: true; result: ExamResult };
