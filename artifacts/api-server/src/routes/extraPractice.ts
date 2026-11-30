import { Router, type Request, type Response } from "express";
import type OpenAI from "openai";
import { db } from "@workspace/db";
import { reviewItems, type InsertReviewItem } from "@workspace/db/schema";
import { eq, and, isNotNull, sql } from "drizzle-orm";
import { loadFullPathway } from "../lib/pathwayDb";
import { getAuthUserId } from "../lib/auth";
import { logger } from "../lib/logger";
import { deductCredits, ACTION_COSTS } from "../lib/credits";
import { OPENAI_TEXT_MODEL, getTextClient, parseStructuredJson } from "../lib/aiProvider";

const router = Router();

// ─── AI generation of flashcards + extra MCQ questions from a pathway's content ─

const PER_CALL_TIMEOUT_MS = 60_000;
const MIN_ACCEPTABLE_ITEMS = 4;

const EXTRA_PRACTICE_PROMPT = `You are MAIA, an expert nursing tutor for Bio-Sync Academy. A student wants extra practice on a study pathway they already completed or are working through. You are given the pathway's lesson content as context only — never copy sentences from it verbatim.

Generate spaced-repetition flashcards and additional NCLEX-style multiple choice questions that reinforce the pathway's key concepts, going beyond anything already covered.

Respond ONLY with valid JSON matching this exact schema:
{
  "flashcards": [
    { "front": "string (a concise question or prompt testing one concept)", "back": "string (the answer, 1-3 sentences, clinically precise)" }
  ],
  "questions": [
    {
      "question": "string (NCLEX-style clinical scenario or application question)",
      "options": ["string", "string", "string", "string"],
      "correct": 0,
      "explanation": "string (3-5 sentences: (1) why the correct answer is right with clinical reasoning, (2) why the most tempting wrong answer is incorrect and could mislead a student, (3) a brief clinical tip connecting this to real bedside practice or NCLEX thinking)"
    }
  ]
}

Strict rules:
- Include exactly 8 flashcards and exactly 8 questions
- NEVER copy sentences verbatim from the source material — write in your own words
- "correct" is the 0-based index of the correct option
- All 4 options must be plausible at first glance; only one is unambiguously correct
- Vary the concepts tested across items — do not repeat the same fact twice`;

interface RawFlashcard { front?: string; back?: string; }
interface RawQuestion { question?: string; options?: string[]; correct?: number; explanation?: string; }

function isValidFlashcard(f: RawFlashcard): f is Required<RawFlashcard> {
  return typeof f?.front === "string" && f.front.length > 3 && typeof f?.back === "string" && f.back.length > 3;
}

function isValidQuestion(q: RawQuestion): q is Required<RawQuestion> {
  return (
    typeof q?.question === "string" &&
    q.question.length > 5 &&
    Array.isArray(q?.options) &&
    q.options.length >= 4 &&
    typeof q?.correct === "number"
  );
}

interface LessonLike { title: string; content: string | null }
interface QuizLike { question: string | null; options: string[] | null; correct: number | null }

function buildFallbackExtraPractice(
  lessons: LessonLike[],
  quizzes: QuizLike[],
  pathwayTitle: string,
): { flashcards: Array<{ front: string; back: string }>; questions: Array<{ question: string; options: string[]; correct: number; explanation?: string }> } {
  const flashcards: Array<{ front: string; back: string }> = [];

  for (const lesson of lessons) {
    if (flashcards.length >= 8) break;
    const content = (lesson.content ?? "").replace(/[*#-]/g, "").replace(/\s+/g, " ").trim();
    if (content.length < 40) continue;
    const firstSentence = content.split(/(?<=[.!?])\s+/)[0]?.slice(0, 300) ?? content.slice(0, 200);
    flashcards.push({
      front: `What's the key takeaway from "${lesson.title}"?`,
      back: firstSentence,
    });
  }

  while (flashcards.length < 4) {
    flashcards.push({
      front: `Review: ${pathwayTitle}`,
      back: "Revisit this pathway's lessons for the core concept — not enough source content was available to auto-generate a specific card.",
    });
  }

  const questions: Array<{ question: string; options: string[]; correct: number; explanation?: string }> = quizzes
    .filter((q): q is { question: string; options: string[]; correct: number } =>
      typeof q.question === "string" && Array.isArray(q.options) && q.options.length >= 4 && typeof q.correct === "number")
    .map(q => ({ question: q.question, options: q.options.slice(0, 4), correct: q.correct }));

  while (questions.length < 4) {
    questions.push({
      question: `Which action best reflects safe nursing practice when applying the concepts from "${pathwayTitle}"?`,
      options: [
        "Skipping assessment steps to save time",
        "Applying clinical judgment based on thorough patient assessment",
        "Relying solely on memorized facts without context",
        "Deferring all decisions to another provider",
      ],
      correct: 1,
      explanation: "Safe nursing practice always centers on assessment-driven clinical judgment.",
    });
  }

  return { flashcards: flashcards.slice(0, 8), questions: questions.slice(0, 8) };
}

async function generateExtraPracticeContent(
  lessons: LessonLike[],
  quizzes: QuizLike[],
  pathwayTitle: string,
): Promise<{ flashcards: Array<{ front: string; back: string }>; questions: Array<{ question: string; options: string[]; correct: number; explanation?: string }> }> {
  const lessonText = lessons.map(l => `${l.title}\n${l.content ?? ""}`).join("\n\n").slice(0, 12_000);

  const aiClient = await getTextClient();

  if (aiClient) {
    try {
      const completion = await aiClient.chat.completions.create(
        {
          model: OPENAI_TEXT_MODEL,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: EXTRA_PRACTICE_PROMPT },
            { role: "user", content: `Pathway: "${pathwayTitle}"\n\nLesson content (context only — do not copy):\n${lessonText}` },
          ],
        },
        { timeout: PER_CALL_TIMEOUT_MS, maxRetries: 1 },
      );
      const raw = parseStructuredJson<{
        flashcards?: RawFlashcard[];
        questions?: RawQuestion[];
      }>(completion.choices[0].message.content);
      const flashcards = (raw.flashcards ?? []).filter(isValidFlashcard).slice(0, 10);
      const questions = (raw.questions ?? []).filter(isValidQuestion).slice(0, 10).map(q => ({
        question: q.question,
        options: q.options.slice(0, 4),
        correct: q.correct,
        explanation: typeof q.explanation === "string" ? q.explanation : undefined,
      }));

      if (flashcards.length >= MIN_ACCEPTABLE_ITEMS && questions.length >= MIN_ACCEPTABLE_ITEMS) {
        return { flashcards, questions };
      }
      logger.warn({ pathwayTitle }, "extra-practice: AI returned too few valid items, using fallback");
    } catch (err: any) {
      logger.warn({ err: err?.message }, "extra-practice: AI call failed, using fallback");
    }
  }

  return buildFallbackExtraPractice(lessons, quizzes, pathwayTitle);
}

export async function generateExtraPracticeForPathway(
  pathwayId: string,
  userId: string,
): Promise<{ flashcards: number; questions: number }> {
  const pathway = await loadFullPathway(pathwayId);
  if (!pathway) throw new Error("Pathway not found");

  const lessons: LessonLike[] = pathway.modules.flatMap(m =>
    m.steps.filter(s => s.type === "lesson").map(s => ({ title: s.title, content: s.content })),
  );
  const quizzes: QuizLike[] = pathway.modules.flatMap(m =>
    m.steps.filter(s => s.type === "quiz").map(s => ({ question: s.question, options: s.options, correct: s.correct })),
  );

  const totalContentLength = lessons.reduce((a, l) => a + (l.content?.length ?? 0), 0);
  if (totalContentLength < 50) throw new Error("This pathway doesn't have enough content yet to generate extra practice");

  // The AI call above can take 60s+; do it before opening any lock/transaction
  // so a slow generation never holds a pooled DB connection or an advisory
  // lock while waiting on an external API.
  const { flashcards, questions } = await generateExtraPracticeContent(lessons, quizzes, pathway.title);

  const now = new Date();
  const rows: InsertReviewItem[] = [
    ...flashcards.map((f) => ({
      userId,
      kind: "flashcard" as const,
      // crypto.randomUUID() (not a Date.now() timestamp) guarantees refId is
      // collision-resistant even when two requests for the same pathway race.
      refId: `xp_${pathwayId}_fc_${crypto.randomUUID()}`,
      pathwayId,
      front: f.front,
      back: f.back,
      sourceLabel: pathway.title,
      dueDate: now,
    })),
    ...questions.map((q) => ({
      userId,
      kind: "question" as const,
      refId: `xp_${pathwayId}_q_${crypto.randomUUID()}`,
      pathwayId,
      question: q.question,
      options: q.options,
      correct: q.correct,
      explanation: q.explanation ?? null,
      sourceLabel: pathway.title,
      dueDate: now,
    })),
  ];

  // Generating extra practice for a pathway a second time replaces the deck
  // (the UI's "Regenerate" action relies on this). Serialize concurrent/rapid
  // calls for the same (userId, pathwayId) with an advisory lock inside a
  // transaction so two racing requests can't both delete-then-insert and
  // leave duplicate or partially-overlapping decks, and so the unique
  // (userId, kind, refId) index can never be hit by an overlapping retry.
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`extra_practice:${userId}:${pathwayId}`}))`);
    await tx.delete(reviewItems).where(and(eq(reviewItems.userId, userId), eq(reviewItems.pathwayId, pathwayId)));
    if (rows.length > 0) await tx.insert(reviewItems).values(rows);
  });

  return { flashcards: flashcards.length, questions: questions.length };
}

// ─── Routes ────────────────────────────────────────────────────────────────────

function serializeItem(item: typeof reviewItems.$inferSelect) {
  return {
    id: item.id,
    refId: item.refId,
    kind: item.kind,
    front: item.front,
    back: item.back,
    question: item.question,
    options: item.options,
    correct: item.correct,
    explanation: item.explanation,
    sourceLabel: item.sourceLabel,
  };
}

router.post("/extra-practice/generate", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { pathwayId } = req.body as { pathwayId?: string };
  if (!pathwayId) { res.status(400).json({ error: "pathwayId is required" }); return; }

  const pathway = await loadFullPathway(pathwayId);
  if (!pathway) { res.status(404).json({ error: "Pathway not found" }); return; }
  if ((pathway.status === "ai-generated" || pathway.status === "pending") && pathway.userId !== userId) {
    res.status(403).json({ error: "You can only generate extra practice for your own pathways" });
    return;
  }

  // Deduct credits for practice deck generation (3 cr). Grace buffer is MAIA-only.
  const deductResult = await deductCredits(userId, ACTION_COSTS.practice_deck, "practice_deck", { pathwayId });
  if (!deductResult.ok) {
    res.status(402).json({
      error: "Insufficient credits",
      creditsNeeded: ACTION_COSTS.practice_deck,
      creditsAvailable: deductResult.creditsAvailable,
    });
    return;
  }

  try {
    const result = await generateExtraPracticeForPathway(pathwayId, userId);
    res.json({ ok: true, pathwayId, ...result });
  } catch (err: any) {
    logger.error({ pathwayId, err: err?.message }, "extra-practice: generation failed");
    res.status(500).json({ error: err?.message || "Failed to generate extra practice" });
  }
});

router.get("/extra-practice/:pathwayId", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const pathwayId = String(req.params.pathwayId);
  const items = await db.select().from(reviewItems)
    .where(and(eq(reviewItems.userId, userId), isNotNull(reviewItems.pathwayId)));

  res.json({
    pathwayId,
    flashcards: items.filter(i => i.kind === "flashcard").map(serializeItem),
    questions: items.filter(i => i.kind === "question").map(serializeItem),
  });
});

router.get("/extra-practice", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const items = await db.select().from(reviewItems)
    .where(and(eq(reviewItems.userId, userId), isNotNull(reviewItems.pathwayId)));

  const groups = new Map<string, { pathwayId: string; pathwayTitle: string; flashcards: ReturnType<typeof serializeItem>[]; questions: ReturnType<typeof serializeItem>[] }>();
  for (const item of items) {
    if (!item.pathwayId) continue;
    if (!groups.has(item.pathwayId)) {
      groups.set(item.pathwayId, {
        pathwayId: item.pathwayId,
        pathwayTitle: item.sourceLabel || "Pathway",
        flashcards: [],
        questions: [],
      });
    }
    const g = groups.get(item.pathwayId)!;
    if (item.kind === "flashcard") g.flashcards.push(serializeItem(item));
    else g.questions.push(serializeItem(item));
  }

  res.json({ groups: Array.from(groups.values()) });
});

export default router;
