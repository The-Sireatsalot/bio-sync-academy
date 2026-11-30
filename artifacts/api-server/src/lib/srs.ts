// SM-2 style spaced-repetition scheduling.
// Grades map to SM-2 quality (0-5): "again" -> 1, "hard" -> 3, "good" -> 4, "easy" -> 5.

export type ReviewGrade = "again" | "hard" | "good" | "easy";

export interface SrsState {
  interval: number; // days
  easeFactor: number; // x100, e.g. 250 = 2.50
  repetitions: number;
}

export interface SrsResult extends SrsState {
  dueDate: Date;
}

const GRADE_QUALITY: Record<ReviewGrade, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
};

export function gradeToQuality(grade: ReviewGrade): number {
  return GRADE_QUALITY[grade];
}

/**
 * Applies the SM-2 algorithm to compute the next interval, ease factor, and due date.
 */
export function applySm2(state: SrsState, grade: ReviewGrade, now: Date = new Date()): SrsResult {
  const quality = gradeToQuality(grade);
  let { interval, easeFactor, repetitions } = state;

  if (quality < 3) {
    // Failed recall — reset repetitions, review again soon.
    repetitions = 0;
    interval = 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) {
      interval = 1;
    } else if (repetitions === 2) {
      interval = 6;
    } else {
      interval = Math.round((interval * easeFactor) / 100);
    }
  }

  // Ease factor update (classic SM-2 formula, scaled by 100)
  const efDelta = (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)) * 100;
  easeFactor = Math.max(130, Math.round(easeFactor + efDelta));

  const dueDate = new Date(now);
  dueDate.setDate(dueDate.getDate() + interval);

  return { interval, easeFactor, repetitions, dueDate };
}

export const DEFAULT_SRS_STATE: SrsState = {
  interval: 1,
  easeFactor: 250,
  repetitions: 0,
};
