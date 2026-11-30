import { db } from "@workspace/db";
import { pathways, pathwayModules, pathwaySteps } from "@workspace/db/schema";
import { eq, asc } from "drizzle-orm";

export type PathwayStepType =
  | "lesson" | "quiz" | "checkpoint"
  | "flashcard" | "true_false" | "fill_blank"
  | "drag_drop" | "case_study" | "mnemonic"
  | "summary" | "challenge" | "med_math";

export interface PathwayStepInput {
  id: string;
  type: PathwayStepType;
  title: string;
  content?: string | null;
  question?: string | null;
  options?: string[] | null;
  correct?: number | null;
  explanation?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface PathwayModuleInput {
  id: string;
  title: string;
  minQuizScore?: number;
  steps: PathwayStepInput[];
}

export interface PathwayInput {
  id: string;
  title: string;
  description: string;
  category?: string | null;
  difficulty?: string | null;
  status: "official" | "ai-generated" | "pending" | "community";
  userId?: string | null;
  sourceFiles?: string[] | null;
  modules: PathwayModuleInput[];
}

/** Inserts a full pathway (with modules + steps) into the database. Idempotent on pathway id. */
export async function insertPathway(input: PathwayInput): Promise<void> {
  const existing = await db.select({ id: pathways.id }).from(pathways).where(eq(pathways.id, input.id));
  if (existing.length > 0) return;

  // Pathway + modules + steps are inserted as a single transaction — if any
  // insert in the middle fails (bad step data, connection drop, etc.) the
  // whole pathway is rolled back rather than left as a partial/orphaned
  // pathway with some modules or steps missing.
  await db.transaction(async (tx) => {
    await tx.insert(pathways).values({
      id: input.id,
      title: input.title,
      description: input.description,
      category: input.category ?? null,
      difficulty: input.difficulty ?? null,
      status: input.status,
      userId: input.userId ?? null,
      sourceFiles: input.sourceFiles ?? null,
    });

    for (let mi = 0; mi < input.modules.length; mi++) {
      const mod = input.modules[mi];
      await tx.insert(pathwayModules).values({
        id: mod.id,
        pathwayId: input.id,
        title: mod.title,
        order: mi,
        minQuizScore: mod.minQuizScore ?? 70,
      });

      for (let si = 0; si < mod.steps.length; si++) {
        const step = mod.steps[si];
        await tx.insert(pathwaySteps).values({
          id: step.id,
          moduleId: mod.id,
          type: step.type,
          title: step.title,
          content: step.content ?? null,
          question: step.question ?? null,
          options: step.options ?? null,
          correct: step.correct ?? null,
          explanation: step.explanation ?? null,
          metadata: step.metadata ?? null,
          order: si,
        });
      }
    }
  });
}

/** Appends new modules (with steps) to an existing pathway. */
export async function appendModules(pathwayId: string, modules: PathwayModuleInput[]): Promise<void> {
  const existingModules = await db.select().from(pathwayModules)
    .where(eq(pathwayModules.pathwayId, pathwayId))
    .orderBy(asc(pathwayModules.order));
  const startOrder = existingModules.length;

  // Same rationale as insertPathway: a mid-batch failure must not leave a
  // module without its steps, or a duplicate ordering, half-written.
  await db.transaction(async (tx) => {
    for (let mi = 0; mi < modules.length; mi++) {
      const mod = modules[mi];
      await tx.insert(pathwayModules).values({
        id: mod.id,
        pathwayId,
        title: mod.title,
        order: startOrder + mi,
        minQuizScore: mod.minQuizScore ?? 70,
      });

      for (let si = 0; si < mod.steps.length; si++) {
        const step = mod.steps[si];
        await tx.insert(pathwaySteps).values({
          id: step.id,
          moduleId: mod.id,
          type: step.type,
          title: step.title,
          content: step.content ?? null,
          question: step.question ?? null,
          options: step.options ?? null,
          correct: step.correct ?? null,
          explanation: step.explanation ?? null,
          metadata: step.metadata ?? null,
          order: si,
        });
      }
    }
  });
}

export interface StepProgressRow {
  stepId: string;
  moduleId: string;
  completed: boolean;
  correct: boolean | null;
}

export interface UnlockState {
  moduleScores: Record<string, { correct: number; total: number; passed: boolean }>;
  unlockedModules: string[];
  completedStepIds: string[];
}

/**
 * Computes which modules are unlocked (module N unlocks only once module N-1's
 * quiz score meets its minQuizScore threshold) and each module's current quiz
 * score. This is the single source of truth for progression — used both to
 * render unlock state to the client and to gate server-side writes.
 */
export function computeUnlockState(
  pathway: { modules: Array<{ id: string; minQuizScore: number; steps: Array<{ id: string; type: string }> }> },
  progress: StepProgressRow[],
): UnlockState {
  const byStep = new Map(progress.map(p => [p.stepId, p]));
  const moduleScores: UnlockState["moduleScores"] = {};
  const unlockedModules: string[] = [];
  let prevModulePassed = true;

  // Types that count toward the module quiz score (require a correct/incorrect answer)
  const SCORED_TYPES = new Set(["quiz", "checkpoint", "true_false", "fill_blank", "challenge"]);

  for (const mod of pathway.modules) {
    const quizSteps = mod.steps.filter(s => SCORED_TYPES.has(s.type));
    const correct = quizSteps.filter(s => byStep.get(s.id)?.correct).length;
    const total = quizSteps.length;
    const scorePct = total === 0 ? 100 : Math.round((correct / total) * 100);
    const passed = total === 0 ? true : scorePct >= mod.minQuizScore;
    moduleScores[mod.id] = { correct, total, passed };

    if (prevModulePassed) unlockedModules.push(mod.id);
    prevModulePassed = passed;
  }

  return {
    moduleScores,
    unlockedModules,
    completedStepIds: progress.filter(p => p.completed).map(p => p.stepId),
  };
}

export async function loadFullPathway(pathwayId: string) {
  const [pathway] = await db.select().from(pathways).where(eq(pathways.id, pathwayId));
  if (!pathway) return null;

  const modules = await db.select().from(pathwayModules)
    .where(eq(pathwayModules.pathwayId, pathwayId))
    .orderBy(asc(pathwayModules.order));

  const modulesWithSteps = await Promise.all(modules.map(async (mod) => {
    const steps = await db.select().from(pathwaySteps)
      .where(eq(pathwaySteps.moduleId, mod.id))
      .orderBy(asc(pathwaySteps.order));
    return { ...mod, steps };
  }));

  return { ...pathway, modules: modulesWithSteps };
}
