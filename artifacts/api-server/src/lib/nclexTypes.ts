// Unified NGN (Next Generation NCLEX) question schema.
//
// Every question has a discriminating `type` field plus a type-specific
// payload. The original bank only ever had plain multiple-choice questions
// (`options: string[]`, `correct: "A"|"B"|"C"|"D"`) — that shape is preserved
// as-is for `type: "multiple-choice"` so the existing 3,783 questions did not
// need to be rewritten, only tagged.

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

export interface MultipleChoiceQuestion {
  id: string;
  type: "multiple-choice";
  category: string;
  difficulty: string;
  stem: string;
  options: string[]; // "A. ...", "B. ...", ...
  correct: string; // "A" | "B" | "C" | "D"
  rationale: string;
}

export interface SelectAllQuestion {
  id: string;
  type: "select-all";
  category: string;
  difficulty: string;
  stem: string;
  options: string[]; // "A. ...", "B. ...", ... (4-6 options)
  correct: string[]; // e.g. ["A", "C", "D"]
  rationale: string;
}

export interface BowTiePart {
  options: string[]; // "A. ...", "B. ...", ...
  correct: string[]; // letters, length matches `pick`
  pick: number; // how many the student must choose for this part
}

export interface BowTieQuestion {
  id: string;
  type: "bow-tie";
  category: string;
  difficulty: string;
  stem: string;
  bowTie: {
    conditions: BowTiePart; // "at risk for" — pick 2
    action: BowTiePart; // priority nursing action — pick 1
    parameters: BowTiePart; // monitoring parameters to evaluate outcome — pick 2
  };
  rationale: string;
}

export interface ClozeBlank {
  id: string;
  choices: string[];
  correct: string;
}

export interface ClozeQuestion {
  id: string;
  type: "cloze";
  category: string;
  difficulty: string;
  stem: string;
  cloze: {
    template: string; // sentence with {{blankId}} placeholders
    blanks: ClozeBlank[];
  };
  rationale: string;
}

export interface DragDropQuestion {
  id: string;
  type: "drag-drop";
  category: string;
  difficulty: string;
  stem: string;
  dragDrop: {
    items: { id: string; text: string }[]; // presented shuffled
    correctOrder: string[]; // item ids in correct order
  };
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
    options: string[]; // "A. ...", "B. ...", ...
    correct: string;
  };
  rationale: string;
}

export interface HotspotRegion {
  id: string;
  label: string;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
}

export interface HotspotQuestion {
  id: string;
  type: "hotspot";
  category: string;
  difficulty: string;
  stem: string;
  hotspot: {
    diagramLabel: string; // describes the simplified diagram shown
    regions: HotspotRegion[];
    correctRegionId: string;
  };
  rationale: string;
}

export type CaseStudySubQuestion =
  | MultipleChoiceQuestion
  | SelectAllQuestion;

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
  rationale: string;
}

export interface MedMathNclexStep {
  label: string;
  description: string;
  calculation: string;
  result: string;
}

export interface MedMathNclexQuestion {
  id: string;
  type: "med_math";
  category: string;
  difficulty: string;
  /** Clinical scenario providing patient context. */
  stem: string;
  /** What the student must calculate. */
  question: string;
  formula: string;
  steps: MedMathNclexStep[];
  /** Correct numeric answer — stripped before delivery to client. */
  answer: number;
  unit: string;
  roundingRule: "whole" | "one_decimal" | "two_decimal";
  /** Acceptable delta from the correct answer (inclusive). */
  tolerance: number;
  rationale: string;
}

export type NclexQuestion =
  | MultipleChoiceQuestion
  | SelectAllQuestion
  | BowTieQuestion
  | ClozeQuestion
  | DragDropQuestion
  | TrendQuestion
  | HotspotQuestion
  | CaseStudyQuestion
  | MedMathNclexQuestion;

export function questionType(q: any): NgnQuestionType {
  return (q?.type as NgnQuestionType) || "multiple-choice";
}
