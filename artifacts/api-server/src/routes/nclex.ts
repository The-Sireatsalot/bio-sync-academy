import { Router, type Request, type Response } from "express";
import { readFileSync } from "fs";
import path from "path";
import { eq, and, lt, inArray, desc } from "drizzle-orm";
import { db, nclexGeneratedQuestionsTable, nclexFileGenerationsTable, files } from "@workspace/db";
import { getAuthUserId } from "../lib/auth";
import { generateQuestions, generateBreakdown } from "../lib/nclexGeneration";
import type { NgnQuestionType } from "../lib/nclexTypes";
import { logger } from "../lib/logger";
import { deductCredits, addCredits, getBalance, ACTION_COSTS, ensureUserCredits } from "../lib/credits";

const workspaceRoot = process.cwd().endsWith(path.join("artifacts", "api-server"))
  ? path.resolve(process.cwd(), "../..")
  : process.cwd();

const dataPath = path.resolve(workspaceRoot, "artifacts/api-server/data/nclex-questions.json");
let questions: any[] = [];
try {
  questions = JSON.parse(readFileSync(dataPath, "utf-8"));
} catch {
  // handled gracefully
}

const router = Router();

function partCorrect(part: { correct: string[] }, selected: string[] | undefined): boolean {
  const correctSet = new Set(part.correct);
  const selSet = new Set(selected ?? []);
  return selSet.size === correctSet.size && [...selSet].every((l) => correctSet.has(l));
}

function gradeAnswer(question: any, answer: any): { correct: boolean; correctAnswer?: unknown; subResults?: unknown; unit?: string | null; steps?: unknown[] } {
  const type = question.type || "multiple-choice";
  switch (type) {
    case "multiple-choice": {
      const correct = answer?.letter === question.correct;
      return { correct, correctAnswer: question.correct };
    }
    case "select-all": {
      const correctSet = new Set(question.correct as string[]);
      const selected = new Set((answer?.letters ?? []) as string[]);
      const correct = selected.size === correctSet.size && [...selected].every((l) => correctSet.has(l));
      const allLetters = new Set([...correctSet, ...selected]);
      const subResults: Record<string, "correct" | "incorrect" | "missed"> = {};
      for (const letter of allLetters) {
        if (selected.has(letter) && correctSet.has(letter)) subResults[letter] = "correct";
        else if (selected.has(letter)) subResults[letter] = "incorrect";
        else subResults[letter] = "missed";
      }
      return { correct, correctAnswer: question.correct, subResults };
    }
    case "bow-tie": {
      const { conditions, action, parameters } = question.bowTie;
      const condCorrect = partCorrect(conditions, answer?.conditions);
      const actCorrect = partCorrect(action, answer?.action);
      const parCorrect = partCorrect(parameters, answer?.parameters);
      const correct = condCorrect && actCorrect && parCorrect;
      return {
        correct,
        correctAnswer: {
          conditions: conditions.correct,
          action: action.correct,
          parameters: parameters.correct,
        },
        subResults: {
          conditions: condCorrect,
          action: actCorrect,
          parameters: parCorrect,
        },
      };
    }
    case "cloze": {
      const values = answer?.values ?? {};
      const correct = (question.cloze.blanks as Array<{ id: string; correct: string }>).every(
        (b) => String(values[b.id]).trim() === String(b.correct).trim()
      );
      return {
        correct,
        correctAnswer: Object.fromEntries(
          (question.cloze.blanks as Array<{ id: string; correct: string }>).map((b) => [b.id, String(b.correct).trim()])
        ),
      };
    }
    case "drag-drop": {
      const order = (answer?.order ?? []) as string[];
      const correctOrder = question.dragDrop.correctOrder as string[];
      const correct = order.length === correctOrder.length && order.every((id, i) => id === correctOrder[i]);
      return { correct, correctAnswer: correctOrder };
    }
    case "trend": {
      const correct = answer?.letter === question.trend.correct;
      return { correct, correctAnswer: question.trend.correct };
    }
    case "hotspot": {
      const correct = answer?.regionId === question.hotspot.correctRegionId;
      return { correct, correctAnswer: question.hotspot.correctRegionId };
    }
    case "case-study": {
      const subAnswers = (answer?.subAnswers ?? []) as any[];
      const subResults = (question.caseStudy.subQuestions as any[]).map((sub, i) => gradeAnswer(sub, subAnswers[i]));
      const correct = subResults.every((r) => r.correct);
      return { correct, subResults };
    }
    case "med_math": {
      const studentVal = parseFloat(String(answer?.value ?? ""));
      const correctAnswer = question.answer as number;
      const tolerance = typeof question.tolerance === "number" ? question.tolerance : 0;
      const correct = !isNaN(studentVal) && Math.abs(studentVal - correctAnswer) <= tolerance;
      return { correct, correctAnswer, unit: question.unit ?? null, steps: question.steps ?? [] };
    }
    default:
      return { correct: false };
  }
}

async function getGeneratedQuestionsForUser(userId: string): Promise<any[]> {
  try {
    const rows = await db
      .select({
        questionData: nclexGeneratedQuestionsTable.questionData,
        sourceFileIds: nclexGeneratedQuestionsTable.sourceFileIds,
      })
      .from(nclexGeneratedQuestionsTable)
      .where(eq(nclexGeneratedQuestionsTable.userId, userId));
    return rows.map((r) =>
      r.sourceFileIds && r.sourceFileIds.length > 0
        ? { ...(r.questionData as Record<string, unknown>), sourceFileIds: r.sourceFileIds }
        : r.questionData
    );
  } catch (err: any) {
    // The static bank is the guaranteed base pool. Generated questions are an
    // optional per-user supplement, so a missing/old/unavailable table must
    // not take the practice endpoint down.
    logger.error(
      { storage: "nclex_generated_questions", err: err?.message ?? "unknown error" },
      "nclex-question-pool: generated-question storage unavailable; using static bank",
    );
    return [];
  }
}

async function addGeneratedQuestions(userId: string, newQuestions: any[], sourceFileIds?: string[]): Promise<void> {
  if (newQuestions.length === 0) return;
  try {
    await db.insert(nclexGeneratedQuestionsTable).values(
      newQuestions.map((q) => ({
        id: q.id as string,
        userId,
        questionData: q,
        sourceFileIds: sourceFileIds && sourceFileIds.length > 0 ? sourceFileIds : null,
      }))
    ).onConflictDoNothing();
  } catch (err: any) {
    throw new Error(`Failed to persist generated questions: ${err?.message ?? "unknown error"}`);
  }
}

/**
 * stripAnswers — allow-list approach.
 *
 * Instead of deleting known answer fields (which leaks any unexpected field
 * that AI-generated questions may add), this function rebuilds the question
 * object from scratch using only the fields that are safe to send before
 * grading.  Any field not explicitly listed here is dropped.
 */
function stripAnswers(question: any): any {
  if (!question || typeof question !== "object") return question;
  // Deep-clone so we never mutate the in-memory bank
  const q = JSON.parse(JSON.stringify(question));

  const type: string = q.type ?? "multiple-choice";

  // Fields shared by every question type
  const safe: Record<string, unknown> = {
    id: q.id,
    type: q.type,
    category: q.category,
    difficulty: q.difficulty,
    stem: q.stem,
    rationale: q.rationale,
  };
  // Provenance metadata (not an answer key) — lets the client show a
  // "From: <filename>" pill on questions generated from uploaded files.
  if (Array.isArray(q.sourceFileIds) && q.sourceFileIds.length > 0) {
    safe.sourceFileIds = q.sourceFileIds;
  }

  switch (type) {
    case "multiple-choice":
      safe.options = q.options;
      // q.correct, q.explanation deliberately excluded
      break;

    case "select-all":
      safe.options = q.options;
      // q.correct deliberately excluded
      break;

    case "bow-tie":
      if (q.bowTie && typeof q.bowTie === "object") {
        const scrubbedPart = (part: any) =>
          part && typeof part === "object"
            ? { options: part.options, pick: part.pick }  // part.correct excluded
            : part;
        safe.bowTie = {
          conditions: scrubbedPart(q.bowTie.conditions),
          action:     scrubbedPart(q.bowTie.action),
          parameters: scrubbedPart(q.bowTie.parameters),
        };
      }
      break;

    case "cloze":
      if (q.cloze && typeof q.cloze === "object") {
        safe.cloze = {
          template: q.cloze.template,
          blanks: Array.isArray(q.cloze.blanks)
            ? q.cloze.blanks.map((b: any) => ({ id: b.id, choices: b.choices }))
            : [],
          // blank.correct deliberately excluded
        };
      }
      break;

    case "drag-drop":
      if (q.dragDrop && typeof q.dragDrop === "object") {
        safe.dragDrop = {
          items: q.dragDrop.items,
          // correctOrder deliberately excluded
        };
      }
      break;

    case "trend":
      if (q.trend && typeof q.trend === "object") {
        safe.trend = {
          metricLabel: q.trend.metricLabel,
          unit:        q.trend.unit,
          timeline:    q.trend.timeline,
          options:     q.trend.options,
          // correct deliberately excluded
        };
      }
      break;

    case "hotspot":
      if (q.hotspot && typeof q.hotspot === "object") {
        safe.hotspot = {
          diagramLabel: q.hotspot.diagramLabel,
          regions:      q.hotspot.regions,
          // correctRegionId deliberately excluded
        };
      }
      break;

    case "case-study":
      if (q.caseStudy && typeof q.caseStudy === "object") {
        safe.caseStudy = {
          tabs: q.caseStudy.tabs,
          subQuestions: Array.isArray(q.caseStudy.subQuestions)
            ? q.caseStudy.subQuestions.map((sub: any) => stripAnswers(sub))
            : [],
          // Any other caseStudy fields excluded
        };
      }
      break;
    case "med_math":
      // Include all non-answer display fields. `answer` is excluded (it's the answer key).
      // Steps are included but with only label + description — calculation/result are
      // the worked answers and are excluded here; the grading endpoint returns them.
      safe.question = q.question;
      safe.formula = q.formula;
      safe.unit = q.unit;
      safe.roundingRule = q.roundingRule;
      safe.tolerance = q.tolerance;
      if (Array.isArray(q.steps)) {
        safe.steps = q.steps.map((s: any) => ({ label: s.label, description: s.description }));
      }
      // q.answer deliberately excluded
      break;
    default:
      // Unknown future type: include options only, nothing answer-like
      safe.options = q.options;
      break;
  }

  return safe;
}

async function findQuestionById(id: string, userId: string | null): Promise<any | null> {
  let found: any = questions.find((q) => q.id === id) ?? null;

  if (!found && userId) {
    const rows = await db
      .select({ questionData: nclexGeneratedQuestionsTable.questionData })
      .from(nclexGeneratedQuestionsTable)
      .where(and(eq(nclexGeneratedQuestionsTable.id, id), eq(nclexGeneratedQuestionsTable.userId, userId)))
      .limit(1);
    if (rows[0]) found = rows[0].questionData;
  }

  if (!found && id.includes("::")) {
    const [parentId, subIndexRaw] = id.split("::");
    const subIndex = Number(subIndexRaw);
    let parent: any = questions.find((q) => q.id === parentId) ?? null;
    if (!parent && userId) {
      const rows = await db
        .select({ questionData: nclexGeneratedQuestionsTable.questionData })
        .from(nclexGeneratedQuestionsTable)
        .where(and(eq(nclexGeneratedQuestionsTable.id, parentId), eq(nclexGeneratedQuestionsTable.userId, userId)))
        .limit(1);
      if (rows[0]) parent = rows[0].questionData;
    }
    if (parent?.type === "case-study" && Number.isInteger(subIndex)) {
      found = parent.caseStudy?.subQuestions?.[subIndex] ?? null;
    }
  }

  return found;
}

type NclexFileGenStatus = "queued" | "extracting_text" | "generating" | "ready" | "error";

const NCLEX_FILE_GEN_TTL_MS = 60 * 60 * 1000;
const NCLEX_FILE_GEN_STALE_MS = 10 * 60 * 1000;

async function pruneNclexFileGenerations() {
  const cutoff = new Date(Date.now() - NCLEX_FILE_GEN_TTL_MS);
  await db
    .delete(nclexFileGenerationsTable)
    .where(lt(nclexFileGenerationsTable.updatedAt, cutoff));
}

async function runNclexFileGeneration(
  genId: string,
  userId: string,
  contextText: string,
  types: NgnQuestionType[],
  difficulty: string | undefined,
  category: string | undefined,
  topic: string | undefined,
  count: number,
  sourceFileIds: string[],
) {
  try {
    await db
      .update(nclexFileGenerationsTable)
      .set({ status: "extracting_text", progress: 15, updatedAt: new Date() })
      .where(eq(nclexFileGenerationsTable.id, genId));
    await new Promise((r) => setTimeout(r, 250));

    await db
      .update(nclexFileGenerationsTable)
      .set({ status: "generating", progress: 35, updatedAt: new Date() })
      .where(eq(nclexFileGenerationsTable.id, genId));

    const result = await generateQuestions({ types, difficulty, category, topic, count, contextText });

    await addGeneratedQuestions(userId, result.questions, sourceFileIds);

    await db
      .update(nclexFileGenerationsTable)
      .set({
        status: "ready",
        progress: 100,
        addedCount: result.questions.length,
        addedQuestionIds: result.questions.map((q: any) => q.id as string),
        updatedAt: new Date(),
      })
      .where(eq(nclexFileGenerationsTable.id, genId));

    logger.info({ genId, added: result.questions.length }, "nclex-generate-from-file: complete");
  } catch (err: any) {
    logger.error({ genId, err: err?.message }, "nclex-generate-from-file: failed");
    // Refund credits since generation did not complete
    addCredits(userId, ACTION_COSTS.nclex_gen, "refund_nclex_gen", true, { reason: "file_generation_failed", genId })
      .catch((refundErr: any) => logger.error({ refundErr: refundErr?.message, genId }, "nclex-generate-from-file: refund failed"));
    logger.info({ userId, genId }, "nclex-generate-from-file: refunding credits after failure");
    await db
      .update(nclexFileGenerationsTable)
      .set({ status: "error", error: "Generation failed — your credits have been refunded. Please try again.", updatedAt: new Date() })
      .where(eq(nclexFileGenerationsTable.id, genId))
      .catch(() => {});
  }
}

router.get("/nclex/bank-stats", (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const stats = {
    total: questions.length,
    byCategory: questions.reduce((acc, q) => {
      acc[q.category] = (acc[q.category] || 0) + 1;
      return acc;
    }, {} as Record<string, number>),
    byDifficulty: questions.reduce((acc, q) => {
      acc[q.difficulty] = (acc[q.difficulty] || 0) + 1;
      return acc;
    }, {} as Record<string, number>),
    byType: questions.reduce((acc, q) => {
      const type = q.type || "multiple-choice";
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>),
  };
  res.json(stats);
});

router.post("/nclex/bank-question", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const {
    category,
    categories,
    types,
    difficulty,
    exclude = [],
    newOnly = false,
    generatedOnly = false,
    onlyIds,
  } = req.body;

  const categoryList: string[] | undefined =
    Array.isArray(categories) && categories.length > 0
      ? categories
      : category
        ? [category]
        : undefined;
  const typeList: string[] | undefined =
    Array.isArray(types) && types.length > 0 ? types : undefined;

  const generated = await getGeneratedQuestionsForUser(userId);
  const pool = generatedOnly ? generated : [...questions, ...generated];

  let criteriaMatched = pool;

  // "Practice these questions now" — restrict the session to an explicit set
  // of question IDs (e.g. the batch just generated from uploaded files).
  // Other filters are skipped so the fresh batch is always reachable.
  if (Array.isArray(onlyIds) && onlyIds.length > 0) {
    const onlySet = new Set(onlyIds as string[]);
    criteriaMatched = criteriaMatched.filter((q) => onlySet.has(q.id));
    const filteredOnly = criteriaMatched.filter((q) => !exclude.includes(q.id));
    if (criteriaMatched.length === 0) {
      res.json({ exhausted: true, noMatch: true });
      return;
    }
    if (filteredOnly.length === 0) {
      res.json({ exhausted: true });
      return;
    }
    const idx = Math.floor(Math.random() * filteredOnly.length);
    res.json(stripAnswers(filteredOnly[idx]));
    return;
  }

  if (categoryList) {
    const normalized = categoryList.map((c) => c.replace(/-/g, " "));
    criteriaMatched = criteriaMatched.filter(
      (q) => categoryList.includes(q.category) || normalized.includes(q.category?.replace(/-/g, " "))
    );
  }

  if (typeList) {
    criteriaMatched = criteriaMatched.filter((q) => typeList.includes(q.type || "multiple-choice"));
  }

  if (difficulty) {
    criteriaMatched = criteriaMatched.filter((q) => q.difficulty === difficulty);
  }

  const filtered = criteriaMatched.filter((q) => !exclude.includes(q.id));

  if (criteriaMatched.length === 0) {
    res.json({ exhausted: true, noMatch: true });
    return;
  }

  if (filtered.length === 0) {
    if (newOnly) {
      res.json({ exhausted: true });
      return;
    }
    const randomIdx = Math.floor(Math.random() * criteriaMatched.length);
    res.json({ ...stripAnswers(criteriaMatched[randomIdx]), bankReset: true });
    return;
  }

  const randomIdx = Math.floor(Math.random() * filtered.length);
  res.json(stripAnswers(filtered[randomIdx]));
});

router.post("/nclex/grade-answer", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const { questionId, answer } = req.body ?? {};
  const question = typeof questionId === "string" ? await findQuestionById(questionId, userId) : null;

  if (!question) {
    res.status(404).json({ error: "question-not-found" });
    return;
  }
  const result = gradeAnswer({ ...question, type: question.type || "multiple-choice" }, answer ?? {});
  res.json(result);
});

/**
 * Return the signed-in student's generated question library. Answers are
 * stripped with the same allow-list used by the practice endpoint, so this
 * browse/replay surface cannot expose answer keys.
 */
router.get("/nclex/generated", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const requestedLimit = Number.parseInt(String(req.query.limit ?? "20"), 10);
  const requestedOffset = Number.parseInt(String(req.query.offset ?? "0"), 10);
  const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 20;
  const offset = Number.isFinite(requestedOffset) ? Math.max(requestedOffset, 0) : 0;

  const rows = await db
    .select({
      id: nclexGeneratedQuestionsTable.id,
      questionData: nclexGeneratedQuestionsTable.questionData,
      sourceFileIds: nclexGeneratedQuestionsTable.sourceFileIds,
      createdAt: nclexGeneratedQuestionsTable.createdAt,
    })
    .from(nclexGeneratedQuestionsTable)
    .where(eq(nclexGeneratedQuestionsTable.userId, userId))
    .orderBy(
      desc(nclexGeneratedQuestionsTable.createdAt),
      desc(nclexGeneratedQuestionsTable.id),
    )
    .limit(limit + 1)
    .offset(offset);

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit).map((row) => ({
    ...stripAnswers({
      ...(row.questionData as Record<string, unknown>),
      id: row.id,
      ...(row.sourceFileIds && row.sourceFileIds.length > 0 ? { sourceFileIds: row.sourceFileIds } : {}),
    }),
    createdAt: row.createdAt.toISOString(),
  }));

  res.json({ questions: page, limit, offset, hasMore });
});

router.post("/nclex/rate-question", (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const { questionId, rating } = req.body;
  req.log.info({ questionId, rating }, "Question rated");
  res.json({ ok: true });
});

const EXAM_TIME_LIMIT_MS = 90 * 60 * 1000;
const EXAM_MAX_QUESTIONS = 75;
const EXAM_MIN_QUESTIONS = 15;
const EXAM_K_BASE = 1.4;
const EXAM_SE_BASE = 1.5;
const EXAM_CONFIDENCE_Z = 1.4;
const EXAM_SESSION_TTL_MS = 4 * 60 * 60 * 1000;

interface ExamSession {
  id: string;
  userId: string | null;
  pool: any[];
  theta: number;
  answeredCount: number;
  correctCount: number;
  seenIds: Set<string>;
  categoryStats: Record<string, { correct: number; total: number }>;
  currentQuestionId: string;
  status: "active" | "finished";
  startedAt: number;
  timeLimitMs: number;
  minQuestions: number;
  maxQuestions: number;
  endless: boolean;
  endReason?: string;
}

const examSessions = new Map<string, ExamSession>();

function pruneExamSessions() {
  const cutoff = Date.now() - EXAM_SESSION_TTL_MS;
  for (const [id, session] of examSessions) {
    if (session.startedAt < cutoff) examSessions.delete(id);
  }
}

function thetaToDifficulty(theta: number): "easy" | "medium" | "hard" {
  if (theta <= -0.4) return "easy";
  if (theta >= 0.4) return "hard";
  return "medium";
}

function pickExamQuestion(pool: any[], seenIds: Set<string>, targetDifficulty: "easy" | "medium" | "hard"): any | null {
  const unseen = pool.filter((q) => !seenIds.has(q.id));
  if (unseen.length === 0) return null;
  const order: Array<"easy" | "medium" | "hard"> =
    targetDifficulty === "easy" ? ["easy", "medium", "hard"]
    : targetDifficulty === "hard" ? ["hard", "medium", "easy"]
    : ["medium", "easy", "hard"];
  for (const diff of order) {
    const matches = unseen.filter((q) => (q.difficulty || "medium") === diff);
    if (matches.length > 0) return matches[Math.floor(Math.random() * matches.length)];
  }
  return unseen[Math.floor(Math.random() * unseen.length)];
}

router.post("/nclex/exam/start", async (req: Request, res: Response) => {
  const { categories, types, endless = false } = req.body as { categories?: string[]; types?: string[]; endless?: boolean };
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const generated = await getGeneratedQuestionsForUser(userId);
  const pool = [...questions, ...generated];

  let criteriaMatched = pool;
  if (Array.isArray(categories) && categories.length > 0) {
    const normalized = categories.map((c) => c.replace(/-/g, " "));
    criteriaMatched = criteriaMatched.filter(
      (q) => categories.includes(q.category) || normalized.includes(q.category?.replace(/-/g, " "))
    );
  }
  if (Array.isArray(types) && types.length > 0) {
    criteriaMatched = criteriaMatched.filter((q) => types.includes(q.type || "multiple-choice"));
  }

  if (criteriaMatched.length === 0) {
    res.status(400).json({ error: "No questions match the selected categories/types" });
    return;
  }

  const first = pickExamQuestion(criteriaMatched, new Set(), "medium");
  if (!first) {
    res.status(400).json({ error: "No questions available for this exam" });
    return;
  }

  pruneExamSessions();
  const sessionId = `exam_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const isEndless = endless === true;
  const session: ExamSession = {
    id: sessionId,
    userId,
    pool: criteriaMatched,
    theta: 0,
    answeredCount: 0,
    correctCount: 0,
    seenIds: new Set([first.id]),
    categoryStats: {},
    currentQuestionId: first.id,
    status: "active",
    startedAt: Date.now(),
    timeLimitMs: isEndless ? Number.MAX_SAFE_INTEGER : EXAM_TIME_LIMIT_MS,
    minQuestions: EXAM_MIN_QUESTIONS,
    maxQuestions: isEndless ? criteriaMatched.length : EXAM_MAX_QUESTIONS,
    endless: isEndless,
  };
  examSessions.set(sessionId, session);

  res.json({
    sessionId,
    question: stripAnswers(first),
    questionNumber: 1,
    timeLimitMs: session.timeLimitMs,
    maxQuestions: session.maxQuestions,
    minQuestions: session.minQuestions,
    endless: isEndless,
  });
});

router.post("/nclex/exam/:id/answer", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const session = examSessions.get(req.params.id as string);
  if (!session) {
    res.status(404).json({ error: "Exam session not found" });
    return;
  }
  if (session.status !== "active") {
    res.status(400).json({ error: "Exam session already finished" });
    return;
  }
  if (session.userId && session.userId !== userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const { correct, questionId } = req.body as { correct?: unknown; questionId?: string };
  if (typeof correct !== "boolean") {
    res.status(400).json({ error: "correct (boolean) is required" });
    return;
  }
  if (questionId && questionId !== session.currentQuestionId) {
    res.status(409).json({ error: "Answer is for a different question" });
    return;
  }

  const question = await findQuestionById(session.currentQuestionId, session.userId);
  if (!question) {
    res.status(404).json({ error: "question-not-found" });
    return;
  }

  session.answeredCount += 1;
  if (correct) session.correctCount += 1;

  const catKey = question.category || "uncategorized";
  const stat = session.categoryStats[catKey] ?? { correct: 0, total: 0 };
  stat.total += 1;
  if (correct) stat.correct += 1;
  session.categoryStats[catKey] = stat;

  const k = EXAM_K_BASE / Math.sqrt(session.answeredCount + 1);
  session.theta += correct ? k : -k;
  const se = EXAM_SE_BASE / Math.sqrt(session.answeredCount);

  const elapsedMs = Date.now() - session.startedAt;
  const confidenceReached =
    !session.endless &&
    session.answeredCount >= session.minQuestions && Math.abs(session.theta) / se >= EXAM_CONFIDENCE_Z;
  const timeExpired = !session.endless && elapsedMs >= session.timeLimitMs;
  const maxReached = session.answeredCount >= session.maxQuestions;

  let nextQuestion: any = null;
  if (!timeExpired && !maxReached && !confidenceReached) {
    const targetDifficulty = thetaToDifficulty(session.theta);
    nextQuestion = pickExamQuestion(session.pool, session.seenIds, targetDifficulty);
  }

  if (!nextQuestion) {
    session.status = "finished";
    session.endReason = timeExpired
      ? "time"
      : maxReached
        ? "max-questions"
        : confidenceReached
          ? "confidence"
          : "pool-exhausted";

    const passed = session.theta >= 0;
    const confidence = Math.min(0.99, 0.5 + (Math.abs(session.theta) / se / EXAM_CONFIDENCE_Z) * 0.4);
    const categoryBreakdown = Object.entries(session.categoryStats)
      .map(([category, s]) => ({
        category,
        correct: s.correct,
        total: s.total,
        accuracy: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);

    res.json({
      finished: true,
      result: {
        passed,
        confidence,
        questionsAnswered: session.answeredCount,
        correctCount: session.correctCount,
        timeUsedMs: elapsedMs,
        endReason: session.endReason,
        categoryBreakdown,
      },
    });
    return;
  }

  session.seenIds.add(nextQuestion.id);
  session.currentQuestionId = nextQuestion.id;

  res.json({
    finished: false,
    question: stripAnswers(nextQuestion),
    questionNumber: session.answeredCount + 1,
  });
});

function normalizeTypes(raw: unknown): NgnQuestionType[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set(["multiple-choice", "select-all", "bow-tie", "cloze", "drag-drop", "trend", "hotspot", "case-study", "med_math"]);
  return raw.filter((t): t is NgnQuestionType => typeof t === "string" && valid.has(t));
}

router.post("/nclex/generate", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { types, difficulty, category, topic, count } = req.body as {
    types?: string[];
    difficulty?: string;
    category?: string;
    topic?: string;
    count?: number;
  };

  const requestedCount = Math.max(1, Math.min(8, Number(count) || 3));
  const creditCost = ACTION_COSTS.nclex_gen;

  await ensureUserCredits(userId);
  const balance = await getBalance(userId);
  if (balance.total < creditCost) {
    res.status(402).json({
      error: "Insufficient credits for NCLEX generation",
      creditsNeeded: creditCost,
      creditsAvailable: balance.total,
    });
    return;
  }

  let creditsDeducted = false;
  try {
    const deductResult = await deductCredits(userId, creditCost, "nclex_gen", { count: requestedCount });
    if (!deductResult.ok) {
      res.status(402).json({
        error: "Insufficient credits for NCLEX generation",
        creditsNeeded: deductResult.creditsNeeded,
        creditsAvailable: deductResult.creditsAvailable,
      });
      return;
    }
    creditsDeducted = true;

    const result = await generateQuestions({
      types: normalizeTypes(types),
      difficulty,
      category,
      topic,
      count: requestedCount,
    });
    await addGeneratedQuestions(userId, result.questions);

    const updatedBalance = await getBalance(userId);
    res.json({
      questions: result.questions.map(stripAnswers),
      added: result.questions.length,
      usage: {
        creditsUsed: creditCost,
        freeBalance: updatedBalance.freeBalance,
        paidBalance: updatedBalance.paidBalance,
        total: updatedBalance.total,
      },
    });
  } catch (err: any) {
    if (creditsDeducted) {
      addCredits(userId, creditCost, "refund_nclex_gen", true, { reason: "generation_failed" })
        .catch((refundErr: any) => logger.error({ refundErr: refundErr?.message }, "nclex-generate: refund failed"));
      logger.info({ userId }, "nclex-generate: refunding credits after failure");
    }
    logger.error({ err: err?.message }, "nclex-generate: failed");
    res.status(500).json({ error: "Generation failed — your credits have been refunded. Please try again." });
  }
});

router.post("/nclex/generate/from-file", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { fileIds, types, difficulty, category, topic, count } = req.body as {
    fileIds?: string[];
    types?: string[];
    difficulty?: string;
    category?: string;
    topic?: string;
    count?: number;
  };

  if (!Array.isArray(fileIds) || fileIds.length === 0) {
    res.status(400).json({ error: "fileIds is required" });
    return;
  }

  const fileRows = await db
    .select({
      id: files.id,
      name: files.name,
      textContent: files.textContent,
      userId: files.userId,
      ingestionStatus: files.ingestionStatus,
    })
    .from(files)
    .where(and(inArray(files.id, fileIds), eq(files.userId, userId)));
  if (fileRows.length === 0) {
    res.status(404).json({ error: "No matching files found" });
    return;
  }
  if (fileRows.some((file) => file.ingestionStatus !== "ready" && file.ingestionStatus !== "partially_readable")) {
    res.status(409).json({ error: "Selected files are still being processed or cannot be read.", retryable: true });
    return;
  }
  const contextText = fileRows.map((f) => f.textContent).filter(Boolean).join("\n\n---\n\n");
  if (contextText.trim().length < 20) {
    res.status(400).json({ error: "No text could be extracted from the selected file(s)" });
    return;
  }

  const requestedCount = Math.max(1, Math.min(8, Number(count) || 5));
  const creditCost = ACTION_COSTS.nclex_gen;

  await ensureUserCredits(userId);
  const deductResult = await deductCredits(userId, creditCost, "nclex_gen", { count: requestedCount });
  if (!deductResult.ok) {
    res.status(402).json({
      error: "Insufficient credits for NCLEX generation",
      creditsNeeded: deductResult.creditsNeeded,
      creditsAvailable: deductResult.creditsAvailable,
    });
    return;
  }

  pruneNclexFileGenerations().catch(() => {});

  const genId = `nclexgen_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await db.insert(nclexFileGenerationsTable).values({
    id: genId,
    userId,
    status: "queued",
    progress: 0,
    requestedCount,
    addedCount: 0,
  });

  runNclexFileGeneration(
    genId, userId, contextText, normalizeTypes(types), difficulty, category, topic, requestedCount,
    fileRows.map((f) => f.id),
  ).catch(() => {});

  res.status(202).json({ generationId: genId, status: "queued" });
});

router.get("/nclex/generate/:id/status", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const rows = await db
    .select()
    .from(nclexFileGenerationsTable)
    .where(eq(nclexFileGenerationsTable.id, req.params.id as string))
    .limit(1);

  if (!rows[0]) { res.status(404).json({ error: "Not found" }); return; }
  let gen = rows[0];
  if (gen.userId !== userId) { res.status(403).json({ error: "Forbidden" }); return; }

  const inFlightStatuses: string[] = ["queued", "extracting_text", "generating"];
  if (inFlightStatuses.includes(gen.status)) {
    const ageMs = Date.now() - new Date(gen.updatedAt).getTime();
    if (ageMs > NCLEX_FILE_GEN_STALE_MS) {
      const updated = await db
        .update(nclexFileGenerationsTable)
        .set({ status: "error", error: "Generation timed out — please try again", updatedAt: new Date() })
        .where(eq(nclexFileGenerationsTable.id, gen.id))
        .returning();
      if (updated[0]) gen = updated[0];
    }
  }

  res.json({
    generationId: gen.id,
    status: gen.status,
    progress: gen.progress,
    addedCount: gen.addedCount,
    addedQuestionIds: gen.addedQuestionIds ?? undefined,
    updatedAt: gen.updatedAt,
    error: gen.error,
  });
});

// Per-file generated-question counts — powers the "X questions generated"
// badge in the NCLEX page file picker.
router.get("/nclex/generated/file-counts", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const rows = await db
    .select({ sourceFileIds: nclexGeneratedQuestionsTable.sourceFileIds })
    .from(nclexGeneratedQuestionsTable)
    .where(eq(nclexGeneratedQuestionsTable.userId, userId));

  const counts: Record<string, number> = {};
  for (const row of rows) {
    for (const fileId of row.sourceFileIds ?? []) {
      counts[fileId] = (counts[fileId] ?? 0) + 1;
    }
  }
  res.json({ counts });
});

router.post("/nclex/breakdown", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { questionId } = req.body as { questionId?: string };
  if (!questionId) { res.status(400).json({ error: "questionId is required" }); return; }

  const question = await findQuestionById(questionId, userId);
  if (!question) { res.status(404).json({ error: "question-not-found" }); return; }

  const creditCost = ACTION_COSTS.nclex_gen;
  await ensureUserCredits(userId);
  const deductResult = await deductCredits(userId, creditCost, "nclex_gen", { action: "breakdown", questionId });
  if (!deductResult.ok) {
    res.status(402).json({
      error: "Insufficient credits for breakdown",
      creditsNeeded: deductResult.creditsNeeded,
      creditsAvailable: deductResult.creditsAvailable,
    });
    return;
  }

  try {
    const breakdown = await generateBreakdown({
      stem: question.stem,
      rationale: question.rationale ?? "",
      category: question.category ?? "prioritization",
      type: question.type ?? "multiple-choice",
    });
    const updatedBalance = await getBalance(userId);
    res.json({
      breakdown,
      usage: {
        creditsUsed: creditCost,
        freeBalance: updatedBalance.freeBalance,
        paidBalance: updatedBalance.paidBalance,
        total: updatedBalance.total,
      },
    });
  } catch (err: any) {
    logger.error({ err: err?.message }, "nclex-breakdown: failed");
    res.status(500).json({ error: err?.message || "Failed to generate breakdown" });
  }
});

export default router;
