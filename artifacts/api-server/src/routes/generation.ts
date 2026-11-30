import { Router, type Request, type Response } from "express";
import type OpenAI from "openai";
import { db, files } from "@workspace/db";
import { inArray, eq, and } from "drizzle-orm";
import { insertPathway, appendModules, loadFullPathway, type PathwayModuleInput, type PathwayStepInput } from "../lib/pathwayDb";
import { getAuthUserId } from "../lib/auth";
import { logger } from "../lib/logger";
import { generateExtraPracticeForPathway } from "./extraPractice";
import { deductCredits, refundPathwayGenerationCredits, ACTION_COSTS, ensureUserCredits } from "../lib/credits";
import {
  createGenerationJob,
  getGenerationJob,
  updateGenerationJob,
  pruneGenerationJobs,
  type GenerationStatus,
} from "../lib/generationJobs";
import {
  buildSourceBackedQuestions,
  selectDistinctPathwayQuestions,
  stripQuestionMetadata,
  validatePathwayQuestion,
  type PathwayQuestionCandidate,
  type ValidatedPathwayQuestion,
} from "../lib/pathwayQuestions";
import { OPENAI_TEXT_MODEL, getTextClient, parseStructuredJson } from "../lib/aiProvider";

const router = Router();

// ─── Helpers ──────────────────────────────────────────────────────────────────
// Generation job state (status/progress/result/error) is persisted via
// ../lib/generationJobs instead of an in-memory map so a status/result poll
// survives a server restart, and so an interrupted job can be reconciled and
// refunded on the next startup (see reconcileOrphanedGenerationJobs).

async function setProgress(genId: string, status: GenerationStatus, pct: number): Promise<void> {
  await updateGenerationJob(genId, { status, progress: pct });
}

// ─── Text utilities ───────────────────────────────────────────────────────────

function cleanText(raw: string): string {
  return raw
    .replace(/\f/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isHeaderLine(line: string): boolean {
  const t = line.trim();
  if (t.length === 0 || t.length > 100) return false;
  if (/^(chapter|section|part|unit|module|topic)\s+[\dIVXivx]/i.test(t)) return true;
  if (/^\d+[.)]\s+[A-Z]/.test(t)) return true;
  if (t === t.toUpperCase() && t.length > 3 && /[A-Z]/.test(t)) return true;
  if (t.endsWith(":") && t.length < 60) return true;
  return false;
}

// ─── Chunker ──────────────────────────────────────────────────────────────────
// Splits cleaned text into ~600-word segments that respect paragraph/heading boundaries.

interface Chunk {
  title: string;
  content: string;
  wordCount: number;
}

function chunkText(text: string, targetWords = 600): Chunk[] {
  const lines = text.split("\n");
  const chunks: Chunk[] = [];
  let currentTitle = "Introduction";
  let currentLines: string[] = [];
  let currentWords = 0;

  const flush = () => {
    const content = currentLines.join("\n").trim();
    if (content.length > 80) {
      chunks.push({ title: currentTitle, content, wordCount: currentWords });
    }
    currentLines = [];
    currentWords = 0;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const wc = trimmed ? trimmed.split(/\s+/).length : 0;

    if (isHeaderLine(trimmed)) {
      if (currentWords > 150) flush();
      const newTitle = trimmed.replace(/:$/, "").replace(/^\d+[.)]\s+/, "").trim();
      if (newTitle) currentTitle = newTitle;
    }

    if (currentWords + wc > targetWords * 1.5 && currentWords > targetWords * 0.35) {
      flush();
    }

    currentLines.push(line);
    currentWords += wc;
  }

  flush();

  // Ensure at least 3 chunks — split the largest if needed
  while (chunks.length < 3 && chunks.length > 0) {
    const maxIdx = chunks.reduce((best, c, i) => c.wordCount > chunks[best].wordCount ? i : best, 0);
    const big = chunks[maxIdx];
    const midLines = big.content.split("\n");
    const mid = Math.ceil(midLines.length / 2);
    const a = midLines.slice(0, mid).join("\n").trim();
    const b = midLines.slice(mid).join("\n").trim();
    if (!a || !b) break;
    chunks.splice(maxIdx, 1,
      { title: big.title, content: a, wordCount: Math.floor(big.wordCount / 2) },
      { title: `${big.title} (continued)`, content: b, wordCount: Math.ceil(big.wordCount / 2) },
    );
  }

  return chunks.length > 0 ? chunks : [{ title: "Content", content: text.slice(0, 4000), wordCount: 0 }];
}

// ─── Fallback lesson utilities (used when AI is unavailable) ──────────────────

const CLINICAL_RE =
  /patient|nurs|clinical|medic|drug|dose|symptom|assessment|intervention|care|treatment|administer|monitor|IV\b|vital sign|mg |mL\b|mcg|mmHg|bpm|administr|prescri|diagnos|therapeut|pharmacol|contraindic|pathophysiol/i;

const DEFINITION_RE =
  /\b(is a |is an |are a |are an |refers? to|is defined|are defined|means |involves |consists? of |includes? )\b/i;

function splitSentences(text: string): string[] {
  return text
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z"(])/)
    .map(s => s.trim())
    .filter(s => s.length > 20);
}

function boldSubject(sentence: string): string {
  return sentence.replace(
    /^([A-Z][^.,(]{4,55}?)\s+(is a |is an |are a |are an |is |are |refers? to |means )/,
    (_, subj, verb) => `**${subj.trim()}** ${verb}`,
  );
}

function buildFallbackLesson(content: string, title: string): string {
  const text = content.replace(/\s+/g, " ").slice(0, 3000).trim();
  const sentences = splitSentences(text);

  const defs = sentences.filter(s => DEFINITION_RE.test(s) && s.length < 240).slice(0, 5);
  const clinical = sentences.filter(s => CLINICAL_RE.test(s) && !DEFINITION_RE.test(s) && s.length < 240).slice(0, 4);
  const general = sentences.filter(s => !DEFINITION_RE.test(s) && !CLINICAL_RE.test(s) && s.length > 40 && s.length < 240).slice(0, 3);

  const parts: string[] = [];
  const intro = sentences.slice(0, 2).join(" ").trim();
  if (intro.length > 30) parts.push(intro, "");

  if (defs.length > 0) {
    parts.push("**Key Concepts**");
    defs.forEach(d => parts.push(`- ${boldSubject(d)}`));
    parts.push("");
  }
  if (clinical.length > 0) {
    parts.push("**Clinical Application**");
    clinical.forEach(c => parts.push(`- ${c}`));
    parts.push("");
  }
  if (general.length > 0 && defs.length + clinical.length < 4) {
    parts.push("**What You Need to Know**");
    general.forEach(g => parts.push(`- ${g}`));
    parts.push("");
  }

  const result = parts.join("\n").trim();
  return result.length > 100 ? result : text.slice(0, 1500);
}

// ─── Fallback pathway builder (no AI required) ────────────────────────────────

interface BuiltPathway {
  title: string;
  description: string;
  category: string;
  difficulty: string;
  modules: PathwayModuleInput[];
}

function buildFallbackPathway(text: string, title: string, sourceLabel: string): BuiltPathway {
  const cleaned = cleanText(text);
  const chunks = chunkText(cleaned);
  const moduleCount = Math.min(5, Math.max(3, chunks.length));
  const chunksPerModule = Math.ceil(chunks.length / moduleCount);
  const genId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const modules: PathwayModuleInput[] = [];

  for (let mi = 0; mi < moduleCount; mi++) {
    const mChunks = chunks.slice(mi * chunksPerModule, (mi + 1) * chunksPerModule);
    if (mChunks.length === 0) continue;

    const moduleTitle = mChunks[0].title;
    const steps: PathwayStepInput[] = [];

    for (let ci = 0; ci < mChunks.length; ci++) {
      const chunk = mChunks[ci];
      const content = buildFallbackLesson(chunk.content, chunk.title);
      if (content.length < 30) continue;
      steps.push({
        id: `s_${genId()}`,
        type: "lesson",
        title: ci === 0 ? `Overview: ${chunk.title}` : chunk.title,
        content,
      });
    }

    if (steps.length === 0) continue;

    const combined = mChunks.map(c => c.content).join(" ");
    const quizzes = buildSourceBackedQuestions(combined, moduleTitle, 10);
    const quizTitles = ["Quick Check", "Module Check", "Final Review"];
    quizzes.forEach((quiz, qi) => {
      const persisted = stripQuestionMetadata(quiz);
      steps.push({
        id: `s_${genId()}`,
        type: "quiz",
        title: persisted.title || quizTitles[qi] || `Module ${mi + 1} Check ${qi + 1}`,
        question: persisted.question,
        options: persisted.options,
        correct: persisted.correct,
        explanation: persisted.explanation,
      });
    });

    modules.push({ id: `m_${genId()}`, title: moduleTitle, steps });
  }

  const totalSteps = modules.reduce((a, m) => a + m.steps.length, 0);
  return {
    title,
    description: `Study pathway from ${sourceLabel}. ${modules.length} modules, ${totalSteps} steps.`,
    category: "Custom",
    difficulty: "Intermediate",
    modules,
  };
}

// ─── MAIA teaching prompt ─────────────────────────────────────────────────────

const MAIA_SYSTEM_PROMPT = `You are MAIA, an expert nursing tutor for Bio-Sync Academy. You are knowledgeable, warm, and direct — like the best nursing instructor a student has ever had.

A student has shared source material on a nursing topic. Your job is to TEACH this topic as if sitting with the student one-on-one. Use the source material ONLY as context to understand the subject matter — do NOT quote or copy any sentence from it verbatim. Explain from first principles: what the concept is, why it matters clinically, how to think about it, and what NCLEX expects nursing students to know.

Respond ONLY with valid JSON matching this exact schema:
{
  "title": "string (concise module title, 3-6 words)",
  "content": "string (your lesson in markdown, 400-550 words. Structure it EXACTLY as follows:\n  1. Opening hook: one sentence describing a realistic patient scenario that instantly grounds why this topic matters clinically.\n  2. Core concept: 2-3 paragraphs explaining the concept from first principles — what it is, why the body works this way, how it presents clinically. Use **bold** for key terms when first introduced. Write in readable paragraphs, NOT bullet lists (except ordered steps where sequence matters).\n  3. Patient example: one concrete paragraph walking through how this plays out at the bedside — what the nurse observes, thinks, and does.\n  4. Common Misconception: one short callout paragraph starting with '**Common Misconception:**' identifying what students most often get wrong and why it is wrong.\n  5. NCLEX Focus: one closing sentence starting with '**NCLEX Focus:**' stating exactly what the exam tests about this concept and how to think about it under pressure.)",
  "quizzes": [
    {
      "title": "string (e.g. 'Clinical Check')",
      "question": "string (complete NCLEX-style scenario question — use priority-setting, delegation, safety/error prevention, or next-clinical-action framing; never ask a generic definition or title-only question)",
      "options": ["string", "string", "string", "string"],
      "correct": 0,
      "explanation": "string (meaningful clinical rationale: explain why the answer is right, why a distractor is wrong, and the nursing reasoning or safety principle)",
      "sourceAnchors": ["string (short source phrase or concept, not a copied sentence)"]
    }
  ],
  "flashcards": [
    {"front": "string (key clinical term, lab value, or concept — 3-10 words)", "back": "string (precise definition or clinical significance — 1-2 sentences)"},
    {"front": "string", "back": "string"}
  ],
  "true_false": [
    {"statement": "string (a definitive clinical statement that is clearly true OR false — no ambiguity)", "isTrue": true, "explanation": "string (1-2 sentences: the clinical reasoning for why it is true or false)"}
  ],
  "fill_in_blank": [
    {"sentence": "string (complete clinical sentence with ___ replacing one key term — make the blank clinically meaningful and unambiguous)", "answer": "string (the exact word or short phrase — match what a student would write)"}
  ],
  "med_math": {
    "stem": "string (ONLY include if this lesson covers pharmacology, dosage, IV rates, or clinical calculations — a realistic patient scenario with the key values: ordered dose, patient weight/age if relevant, and available concentration or tablet strength)",
    "question": "string (the specific calculation question, e.g. 'Calculate the infusion rate in mL/hr.')",
    "formula": "string (the formula to use, e.g. 'Rate (mL/hr) = (Dose × Weight) / Concentration')",
    "steps": [
      {"label": "Step 1", "description": "what the student does", "calculation": "the arithmetic expression", "result": "result with unit"}
    ],
    "answer": 0,
    "unit": "string (e.g. 'mL/hr', 'tablets', 'mL')",
    "roundingRule": "whole",
    "tolerance": 1
  }
}

Strict rules:
- NEVER copy any sentence verbatim from the source material
- Write content entirely in your own voice as a teacher — the student's notes are context, not your script
- Include 0-10 objects in the "quizzes" array. Return fewer when the source is thin; never invent questions to reach a quota.
- Include exactly 2 objects in the "flashcards" array — pick the 2 most important terms from the lesson
- Include exactly 1 object in the "true_false" array — choose a clinically important fact that students commonly misremember
- Include exactly 1 object in the "fill_in_blank" array — target a high-yield clinical term or value
- "correct" is the 0-based index of the correct answer in "options"
- All 4 options must be plausible at first glance; only one is unambiguously correct
- Every quiz must include one or more sourceAnchors naming concepts supported by the source material. Anchors and the question must overlap the source; do not use only the pathway or module title.
- Lesson content MUST be 400-550 words — this is a full teaching lesson, not a summary
- "explanation" must always be present and provide specific clinical reasoning, not generic test-taking filler
- Quiz questions MUST use NCLEX clinical scenario framing — no definition-recall questions
- "med_math" is OPTIONAL — omit the field entirely if the lesson does not involve pharmacology, dosage, IV rates, or clinical calculations. When included, "answer" MUST exactly equal the numeric result of computing the final step's calculation, use clean realistic clinical values, and include 2-4 steps`;

const MAIA_SUMMARY_PROMPT = `You are MAIA, an expert nursing tutor. A student has just completed a module of study. Review the lesson content provided and generate a Key Takeaways card.

Respond ONLY with valid JSON matching this exact schema:
{
  "takeaways": ["string", "string", "string"]
}

Rules:
- Include exactly 3-5 strings in the "takeaways" array (3 minimum, 5 maximum)
- Each takeaway is one crisp clinical bullet (1-2 sentences max) that a student must remember
- Focus on what NCLEX tests: clinical signs, priority actions, safety considerations, or common patient scenarios
- Start each takeaway with a strong action verb or clinical noun — no filler phrases like "It is important to remember..."
- Do NOT copy sentences verbatim from the source material`;

// ─── MAIA AI pathway builder ──────────────────────────────────────────────────

type ChunkLesson = {
  title: string;
  content: string;
  sourceContent: string;
  quizzes: ValidatedPathwayQuestion[];
  flashcards?: Array<{ front: string; back: string }>;
  true_false?: Array<{ statement: string; isTrue: boolean; explanation: string }>;
  fill_in_blank?: Array<{ sentence: string; answer: string }>;
  med_math?: {
    stem: string;
    question: string;
    formula: string;
    answer: number;
    unit: string;
    roundingRule: "whole" | "one_decimal" | "two_decimal";
    tolerance: number;
    steps: Array<{ label: string; description: string; calculation: string; result: string }>;
  };
};

// Hard limits so generation ALWAYS finishes in a bounded time,
// no matter how large the uploaded document is.
const MAX_AI_UNITS = 10;          // max AI calls per generation
const AI_CONCURRENCY = 4;         // parallel AI calls
const PER_CALL_TIMEOUT_MS = 60_000;  // each AI call gets 60s max
const TOTAL_AI_BUDGET_MS = 180_000;  // after 3 min, remaining units use fallback
const MAX_REPAIR_ATTEMPTS = 10;    // at most one repair request per lesson unit
const REPAIR_TIMEOUT_MS = 20_000;

// Merge adjacent chunks into at most `maxUnits` lesson units so huge documents
// don't produce an unbounded number of AI calls.
function mergeChunks(chunks: Chunk[], maxUnits = MAX_AI_UNITS): Chunk[] {
  if (chunks.length <= maxUnits) return chunks;
  const perUnit = Math.ceil(chunks.length / maxUnits);
  const merged: Chunk[] = [];
  for (let i = 0; i < chunks.length; i += perUnit) {
    const group = chunks.slice(i, i + perUnit);
    merged.push({
      title: group[0].title,
      content: group.map(c => c.content).join("\n\n"),
      wordCount: group.reduce((a, c) => a + c.wordCount, 0),
    });
  }
  return merged;
}

export async function buildMAIAPathway(
  genId: string,
  text: string,
  title: string,
  sourceLabel: string,
  onProgress: (pct: number) => void,
): Promise<BuiltPathway> {
  // Lazy-load AI client — defer env-var check to call time so a missing
  // integration degrades to the template fallback instead of crashing the route.
  const aiClient = await getTextClient();

  const cleaned = cleanText(text);
  const chunks = mergeChunks(chunkText(cleaned));
  const genStepId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const deadline = Date.now() + TOTAL_AI_BUDGET_MS;

  logger.info({ genId, units: chunks.length, textLength: cleaned.length }, "generation: starting AI lesson build");

  // ── Phase 1: AI calls with bounded concurrency, timeout, and deadline ─────
  const chunkLessons: ChunkLesson[] = new Array(chunks.length);
  let completed = 0;
  let aiFailures = 0;
  let repairAttempts = 0;

  const processUnit = async (ci: number) => {
    const chunk = chunks[ci];
    const chunkContent = chunk.content.slice(0, 6000);
    const defaultTitle = chunk.title || `Section ${ci + 1}`;

    type RawLesson = {
      title?: string;
      content?: string;
      quizzes?: PathwayQuestionCandidate[];
    };
    let raw: RawLesson = {};
    let usedDegradedFallback = false;

    // ── Try full AI lesson first ──────────────────────────────────────────────
    if (aiClient && Date.now() < deadline) {
      try {
        const completion = await aiClient.chat.completions.create(
          {
            model: OPENAI_TEXT_MODEL,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: MAIA_SYSTEM_PROMPT },
              {
                role: "user",
                content: `Section ${ci + 1} of ${chunks.length} — pathway: "${title}" (source: ${sourceLabel})\n\nSource material (context only — do not copy):\n${chunkContent}`,
              },
            ],
          },
          { timeout: PER_CALL_TIMEOUT_MS, maxRetries: 1 },
        );
        raw = parseStructuredJson<RawLesson>(completion.choices[0].message.content);
      } catch (err: any) {
        aiFailures++;
        logger.warn({ genId, unit: ci, err: err?.message }, "generation: full AI call failed, trying degraded fallback");
      }
    } else if (!aiClient) {
      aiFailures++;
      logger.warn({ genId, unit: ci }, "generation: AI client unavailable, using source-backed fallback");
    } else {
      aiFailures++;
      logger.warn({ genId, unit: ci }, "generation: time budget exceeded, trying degraded fallback");
    }

    // ── Degraded AI fallback: shorter prompt, 15s budget ─────────────────────
    // Used when the full call failed or timed out. Only skipped if AI is completely unreachable.
    const contentMissing = typeof raw.content !== "string" || raw.content.length < 50;
    if (contentMissing && aiClient && Date.now() < deadline) {
      try {
        const degradedCompletion = await aiClient.chat.completions.create(
          {
            model: OPENAI_TEXT_MODEL,
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content: `You are MAIA, a nursing tutor. Write a short teaching lesson (150-200 words) about the given nursing topic. You may include 0-10 source-grounded NCLEX scenario questions; use fewer when the source is thin. Respond ONLY with valid JSON: { "title": "string", "content": "string (150-200 words, plain paragraphs, **bold** key terms)", "quizzes": [{ "title": "Clinical Check", "question": "string (complete patient scenario question, not a definition)", "options": ["string","string","string","string"], "correct": 0, "explanation": "string (specific clinical reasoning)", "sourceAnchors": ["string (source concept)"] }] }. Each question must have four distinct usable options and anchors that overlap the supplied source.`,
              },
              {
                role: "user",
                content: `Topic: "${defaultTitle}" — pathway: "${title}"\n\nSource context:\n${chunkContent.slice(0, 2000)}`,
              },
            ],
          },
          { timeout: 15_000, maxRetries: 0 },
        );
        const degradedRaw = parseStructuredJson<RawLesson>(degradedCompletion.choices[0].message.content);
        if (typeof degradedRaw.content === "string" && degradedRaw.content.length > 50) {
          raw = degradedRaw;
          usedDegradedFallback = true;
          logger.info({ genId, unit: ci }, "generation: degraded AI fallback succeeded");
        }
      } catch (degradedErr: any) {
        logger.warn({ genId, unit: ci, err: degradedErr?.message }, "generation: degraded AI fallback failed, using regex fallback");
      }
    }

    const lessonTitle =
      typeof raw.title === "string" && raw.title.length > 0 ? raw.title : defaultTitle;
    const lessonContent =
      typeof raw.content === "string" && raw.content.length > 50
        ? raw.content
        : buildFallbackLesson(chunkContent, defaultTitle);

    const rawCandidates = Array.isArray(raw.quizzes) ? raw.quizzes : [];
    const validations = rawCandidates.map(candidate =>
      validatePathwayQuestion(candidate, chunkContent, defaultTitle),
    );
    const validQuizzes = validations.flatMap(result =>
      result.valid && result.question ? [result.question] : [],
    );
    const invalidCandidates = rawCandidates
      .map((candidate, index) => ({ candidate, errors: validations[index].errors }))
      .filter(({ errors }) => errors.length > 0);

    // A malformed candidate can receive one targeted repair request for this
    // lesson unit.  The counter is incremented before awaiting so concurrent
    // workers cannot exceed the global cap.
    if (
      invalidCandidates.length > 0
      && aiClient
      && Date.now() < deadline
      && repairAttempts < MAX_REPAIR_ATTEMPTS
    ) {
      repairAttempts++;
      try {
        const repairCompletion = await aiClient.chat.completions.create(
          {
            model: OPENAI_TEXT_MODEL,
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content: `Repair only the invalid pathway quiz candidates. Return valid JSON { "quizzes": [...] }. Each repaired quiz must be a complete nursing scenario question ending in ?, have exactly four distinct usable options, a 0-based correct index, a specific explanation of at least two sentences, and sourceAnchors that name concepts found in the source. Do not invent title-only, generic, or definition-recall questions. Omit any candidate you cannot repair from the source.`,
              },
              {
                role: "user",
                content: `Source:\n${chunkContent.slice(0, 6000)}\n\nInvalid candidates and local diagnostics:\n${JSON.stringify(invalidCandidates)}\n\nReturn repaired candidates only.`,
              },
            ],
          },
          { timeout: REPAIR_TIMEOUT_MS, maxRetries: 0 },
        );
        const repairedRaw = parseStructuredJson<RawLesson>(repairCompletion.choices[0].message.content);
        const repairedCandidates = Array.isArray(repairedRaw.quizzes) ? repairedRaw.quizzes : [];
        repairedCandidates.forEach(candidate => {
          const result = validatePathwayQuestion(candidate, chunkContent, defaultTitle);
          if (result.valid && result.question) validQuizzes.push(result.question);
        });
        logger.info(
          { genId, unit: ci, invalidCount: invalidCandidates.length, repairedCount: validQuizzes.length },
          "generation: candidate repair completed",
        );
      } catch (repairErr: any) {
        logger.warn({ genId, unit: ci, err: repairErr?.message }, "generation: candidate repair failed; omitting invalid candidates");
      }
    }

    chunkLessons[ci] = {
      title: lessonTitle,
      content: lessonContent,
      sourceContent: chunkContent,
      quizzes: selectDistinctPathwayQuestions(validQuizzes, 10),
    };

    completed++;
    logger.debug({ genId, unit: ci, usedDegradedFallback, lessonWords: lessonContent.split(/\s+/).length }, "generation: unit complete");
    // Progress: 20% base + 70% spread across every unit
    onProgress(20 + Math.round((completed / chunks.length) * 70));
  };

  // Worker pool with bounded concurrency
  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(AI_CONCURRENCY, chunks.length) }, async () => {
    while (nextIdx < chunks.length) {
      const ci = nextIdx++;
      await processUnit(ci);
    }
  });
  await Promise.all(workers);

  logger.info({ genId, units: chunks.length, aiFailures, repairAttempts }, "generation: AI lesson build complete");

  // ── Phase 2: group chunk-lessons into 3-5 modules ─────────────────────────
  const moduleCount = Math.min(5, Math.max(1, chunkLessons.length));
  const lessonsPerModule = Math.ceil(chunkLessons.length / moduleCount);
  const modules: PathwayModuleInput[] = [];

  for (let mi = 0; mi < moduleCount; mi++) {
    const mLessons = chunkLessons.slice(mi * lessonsPerModule, (mi + 1) * lessonsPerModule);
    if (mLessons.length === 0) continue;

    const moduleTitle = mLessons[0].title;
    const steps: PathwayStepInput[] = [];

    // One lesson step per chunk-lesson, followed by practice stones
    for (const lesson of mLessons) {
      steps.push({
        id: `s_${genStepId()}`,
        type: "lesson",
        title: lesson.title,
        content: lesson.content,
      });

      // Flashcard stones (2 per lesson)
      (lesson.flashcards ?? []).slice(0, 2).forEach(fc => {
        if (typeof fc.front === "string" && fc.front.length > 2 && typeof fc.back === "string" && fc.back.length > 2) {
          steps.push({
            id: `s_${genStepId()}`,
            type: "flashcard",
            title: fc.front,
            content: fc.front,
            metadata: { back: fc.back },
          });
        }
      });

      // True/False stone (1 per lesson)
      (lesson.true_false ?? []).slice(0, 1).forEach(tf => {
        if (typeof tf.statement === "string" && tf.statement.length > 10) {
          steps.push({
            id: `s_${genStepId()}`,
            type: "true_false",
            title: "True or False?",
            question: tf.statement,
            options: ["True", "False"],
            correct: tf.isTrue ? 0 : 1,
            explanation: typeof tf.explanation === "string" ? tf.explanation : null,
          });
        }
      });

      // Fill-in-the-blank stone (1 per lesson)
      (lesson.fill_in_blank ?? []).slice(0, 1).forEach(fib => {
        if (typeof fib.sentence === "string" && fib.sentence.includes("___") && typeof fib.answer === "string") {
          steps.push({
            id: `s_${genStepId()}`,
            type: "fill_blank",
            title: "Fill in the Blank",
            question: fib.sentence,
            metadata: { answer: fib.answer.toLowerCase().trim() },
          });
        }
      });

      // Med math stone (optional — only emitted by AI for pharmacology/calculation lessons)
      const mm = lesson.med_math;
      if (
        mm &&
        typeof mm.stem === "string" && mm.stem.length > 10 &&
        typeof mm.question === "string" && mm.question.length > 5 &&
        typeof mm.answer === "number" && !isNaN(mm.answer) &&
        typeof mm.unit === "string" &&
        Array.isArray(mm.steps) && mm.steps.length >= 1
      ) {
        const mmId = `mm_${genStepId()}`;
        steps.push({
          id: `s_${genStepId()}`,
          type: "med_math",
          title: "Med Math Practice",
          metadata: {
            id: mmId,
            category: "dosage_weight",
            difficulty: 2,
            stem: mm.stem,
            question: mm.question,
            formula: mm.formula ?? "",
            answer: mm.answer,
            unit: mm.unit,
            roundingRule: mm.roundingRule ?? "whole",
            tolerance: typeof mm.tolerance === "number" ? mm.tolerance : 1,
            steps: mm.steps,
            answerType: "numeric",
            options: null,
            correctOption: null,
            isSeed: false,
          },
        });
      }
    }

    // ── Key Takeaways summary step (AI call, 20s budget) ──────────────────
    if (aiClient) {
      try {
        const combinedLessonText = mLessons.map(l => l.content).join("\n\n").slice(0, 5000);
        const summaryCompletion = await aiClient.chat.completions.create(
          {
            model: OPENAI_TEXT_MODEL,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: MAIA_SUMMARY_PROMPT },
              {
                role: "user",
                content: `Module: "${moduleTitle}" — pathway: "${title}"\n\nLesson content from this module:\n${combinedLessonText}`,
              },
            ],
          },
          { timeout: 20_000, maxRetries: 0 },
        );
        const summaryRaw = parseStructuredJson<{ takeaways?: unknown[] }>(summaryCompletion.choices[0].message.content);
        const takeaways: unknown[] = Array.isArray(summaryRaw.takeaways) ? summaryRaw.takeaways : [];
        const validTakeaways = takeaways
          .filter((t): t is string => typeof t === "string" && t.length > 10)
          .slice(0, 5);
        if (validTakeaways.length >= 2) {
          const summaryContent = validTakeaways.map(t => `- ${t}`).join("\n");
          steps.push({
            id: `s_${genStepId()}`,
            type: "summary",
            title: "Key Takeaways",
            content: `**Key Takeaways**\n\nBefore moving to the quiz, make sure you can recall these clinical essentials:\n\n${summaryContent}`,
          });
          logger.info({ genId, module: mi, takeawayCount: validTakeaways.length }, "generation: summary step generated");
        }
      } catch (summaryErr: any) {
        // Summary is a bonus step — its failure must not block the module
        logger.warn({ genId, module: mi, err: summaryErr?.message }, "generation: summary step AI call failed, skipping");
      }
    }

    // Keep only varied, source-validated questions.  If AI candidates do not
    // survive validation, derive a smaller quiz from defensible source facts
    // rather than filling the module with generic templates.
    const allModuleQuizzes = selectDistinctPathwayQuestions(
      mLessons.flatMap(lesson => lesson.quizzes),
      10,
    );
    const sourceText = mLessons.map(lesson => lesson.sourceContent).join(" ");
    const moduleQuizzes = allModuleQuizzes.length > 0
      ? allModuleQuizzes
      : buildSourceBackedQuestions(sourceText, moduleTitle, 10);

    moduleQuizzes.forEach((question, qi) => {
      const persisted = stripQuestionMetadata(question);
      steps.push({
        id: `s_${genStepId()}`,
        type: "quiz",
        title: persisted.title || (qi === 0 ? "Clinical Check" : `Module Check ${qi + 1}`),
        question: persisted.question,
        options: persisted.options,
        correct: persisted.correct,
        explanation: persisted.explanation,
      });
    });

    modules.push({ id: `m_${genStepId()}`, title: moduleTitle, steps });
  }

  const totalSteps = modules.reduce((a, m) => a + m.steps.length, 0);

  return {
    title,
    description: `MAIA-taught study pathway from ${sourceLabel}. ${modules.length} ${modules.length === 1 ? "module" : "modules"} covering key concepts, clinical application, and NCLEX-style practice.`,
    category: "Custom",
    difficulty: "Intermediate",
    modules,
  };
}

// ─── Background generation runner ─────────────────────────────────────────────

async function runGeneration(
  genId: string,
  text: string,
  title: string,
  sourceLabel: string,
  fileNames: string[],
  userId: string,
  creditsCharged: number,
  targetPathwayId?: string,
  generateExtraPractice?: boolean,
) {
  // Only ever refund if the run's outer catch fires before a pathway result
  // was actually committed to the database — once the student has a real
  // persisted pathway, a later bookkeeping failure must not also refund them.
  let pathwayPersisted = false;
  try {
    await setProgress(genId, "extracting_text", 10);
    await new Promise(r => setTimeout(r, 300));

    await setProgress(genId, "analyzing_structure", 20);
    await new Promise(r => setTimeout(r, 300));

    await setProgress(genId, "building_lessons", 20);

    let built: BuiltPathway;
    try {
      built = await buildMAIAPathway(genId, text, title, sourceLabel, (pct) => {
        setProgress(genId, "building_lessons", pct).catch((err: any) => {
          logger.warn({ genId, err: err?.message }, "generation: progress update failed");
        });
      });
    } catch (err: any) {
      // Full AI failure → fallback to template
      logger.warn({ genId, err: err?.message }, "generation: falling back to template pathway");
      await setProgress(genId, "building_lessons", 80);
      await new Promise(r => setTimeout(r, 400));
      built = buildFallbackPathway(text, title, sourceLabel);
    }

    await setProgress(genId, "generating_quizzes", 93);
    await new Promise(r => setTimeout(r, 200));

    let pathwayId: string;
    if (targetPathwayId) {
      await appendModules(targetPathwayId, built.modules);
      pathwayId = targetPathwayId;
    } else {
      pathwayId = `gen_pw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await insertPathway({
        id: pathwayId,
        title: built.title,
        description: built.description,
        category: built.category,
        difficulty: built.difficulty,
        status: "ai-generated",
        userId,
        sourceFiles: fileNames.length > 0 ? fileNames : null,
        modules: built.modules,
      });
    }
    // The student has now received the thing they paid for — a real, persisted
    // pathway. Nothing after this point may trigger a refund, even if a later
    // bookkeeping step (job-status update, extra-practice bonus) throws.
    pathwayPersisted = true;
    await updateGenerationJob(genId, { pathwayId });

    if (generateExtraPractice && pathwayId) {
      try {
        // Extra practice deck costs credits (practice_deck action) separate from the
        // pathway_gen cost already charged at request time.
        const extraDeductResult = await deductCredits(userId, ACTION_COSTS.practice_deck, "practice_deck");
        if (!extraDeductResult.ok) {
          // Insufficient credits — skip generation rather than proceeding for free.
          logger.warn(
            { genId, pathwayId, creditsNeeded: extraDeductResult.creditsNeeded, creditsAvailable: extraDeductResult.creditsAvailable },
            "generation: insufficient credits for extra practice deck, skipping",
          );
        } else {
          await generateExtraPracticeForPathway(pathwayId, userId);
        }
      } catch (err: any) {
        // Extra practice is a bonus add-on — its failure must not fail the pathway itself.
        logger.warn({ genId, pathwayId, err: err?.message }, "generation: extra practice generation failed");
      }
    }

    await setProgress(genId, "ready", 100);
    logger.info({ genId, pathwayId }, "generation: complete");
  } catch (err: any) {
    logger.error({ genId, err: err?.message }, "generation: failed");
    try {
      await updateGenerationJob(genId, { status: "error", error: err?.message || "Generation failed" });
    } catch (updateErr: any) {
      logger.error({ genId, err: updateErr?.message }, "generation: failed to persist error status");
    }

    // The job never produced a pathway — refund the pathway_gen credits charged
    // at request time so a failed generation never silently costs the student.
    // refundPathwayGenerationCredits is idempotent per genId (DB-enforced), so
    // if the updateGenerationJob below fails after a successful refund, the
    // startup reconciliation retry can safely call it again without double-crediting.
    if (!pathwayPersisted && creditsCharged > 0) {
      try {
        await refundPathwayGenerationCredits(userId, creditsCharged, genId);
        await updateGenerationJob(genId, { refunded: true });
      } catch (refundErr: any) {
        logger.error({ genId, userId, err: refundErr?.message }, "generation: refund after failure failed — will retry at next startup");
      }
    }
  }
}

// ─── Routes ───────────────────────────────────────────────────────────────────

router.post("/generation/pathway", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { fileIds, title, subject, prompt, targetPathwayId, generateExtraPractice } = req.body as {
    fileIds?: string[];
    title?: string;
    subject?: string;
    prompt?: string;
    targetPathwayId?: string;
    generateExtraPractice?: boolean;
  };

  // Validate target pathway before charging credits
  if (targetPathwayId) {
    const target = await loadFullPathway(targetPathwayId);
    if (!target) { res.status(404).json({ error: "Target pathway not found" }); return; }
    if (target.status !== "ai-generated" || target.userId !== userId) {
      res.status(403).json({ error: "You can only add content to your own pathways" });
      return;
    }
  }

  let combinedText: string;
  let fileNames: string[] = [];
  let sourceLabel: string;
  let inferredTitle: string;

  if (fileIds && fileIds.length > 0) {
    const uniqueFileIds = Array.from(new Set(fileIds));
    const fileRows = await db
      .select({
        id: files.id,
        name: files.name,
        textContent: files.textContent,
        userId: files.userId,
        ingestionStatus: files.ingestionStatus,
      })
      .from(files)
      .where(and(inArray(files.id, uniqueFileIds), eq(files.userId, userId)));

    const foundIds = new Set(fileRows.map(f => f.id));
    const missingFileIds = uniqueFileIds.filter(id => !foundIds.has(id));
    if (missingFileIds.length > 0) {
      // Reject the whole request rather than silently generating from whatever
      // subset resolved — a caller who asked for N files must know when one
      // doesn't exist or isn't theirs, instead of getting a pathway built from
      // fewer sources than they intended.
      res.status(400).json({
        error: fileRows.length === 0
          ? "No matching files found"
          : "One or more selected files could not be found. Please re-select your files and try again.",
        missingFileIds,
      });
      return;
    }
    const unreadableFileIds = fileRows
      .filter((file) => file.ingestionStatus !== "ready" && file.ingestionStatus !== "partially_readable")
      .map((file) => file.id);
    if (unreadableFileIds.length > 0) {
      res.status(409).json({
        error: "One or more selected files are still being processed or cannot be read.",
        retryable: true,
        fileIds: unreadableFileIds,
      });
      return;
    }
    fileNames = fileRows.map(f => f.name);
    combinedText = fileRows.map(f => f.textContent).join("\n\n---\n\n");
    sourceLabel = fileNames.length === 1 ? fileNames[0] : `${fileNames.length} uploaded files`;
    inferredTitle = title ||
      (fileNames.length === 1
        ? fileNames[0].replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ")
        : `Study Pathway: ${subject || "Nursing Content"}`);
  } else if (prompt && prompt.trim().length > 0) {
    combinedText = prompt.trim();
    sourceLabel = "your prompt";
    inferredTitle = title || `Study Pathway: ${subject || prompt.trim().slice(0, 60)}`;
  } else {
    res.status(400).json({ error: "fileIds or prompt required" });
    return;
  }

  // All validation passed — charge credits before starting the async job.
  const genId = `gen_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await ensureUserCredits(userId);
  let deductResult: Awaited<ReturnType<typeof deductCredits>>;
  try {
    deductResult = await deductCredits(userId, ACTION_COSTS.pathway_gen, "pathway_gen");
  } catch (err: any) {
    // deductCredits throws when its ledger write fails. The balance mutation
    // and ledger insert are performed by the credit helper; no successful
    // deduction result means this request cannot safely start a job.
    logger.error({ genId, userId, err: err?.message }, "generation: failed to charge credits");
    res.status(500).json({ error: "Failed to start pathway generation. Please try again." });
    return;
  }
  if (!deductResult.ok) {
    res.status(402).json({
      error: "Insufficient credits for pathway generation",
      creditsNeeded: deductResult.creditsNeeded,
      creditsAvailable: deductResult.creditsAvailable,
    });
    return;
  }

  try {
    await pruneGenerationJobs();
    await createGenerationJob({
      id: genId,
      userId,
      title: inferredTitle,
      subject: subject || "nursing",
      fileIds: fileIds || [],
      fileNames,
      targetPathwayId: targetPathwayId ?? null,
      generateExtraPractice: !!generateExtraPractice,
      creditsCharged: ACTION_COSTS.pathway_gen,
    });
  } catch (err: any) {
    // The charge succeeded but the durable job could not be created. Refund
    // synchronously; the idempotent primitive is safe to retry if its own
    // ledger write races with a request retry.
    logger.error({ genId, userId, err: err?.message }, "generation: failed to persist charged job");
    try {
      await refundPathwayGenerationCredits(userId, ACTION_COSTS.pathway_gen, genId);
    } catch (refundErr: any) {
      logger.error(
        { genId, userId, err: refundErr?.message },
        "generation: compensation refund failed after job persistence failure",
      );
    }
    res.status(500).json({ error: "Failed to start pathway generation. Please try again." });
    return;
  }

  runGeneration(
    genId,
    combinedText,
    inferredTitle,
    sourceLabel,
    fileNames,
    userId,
    ACTION_COSTS.pathway_gen,
    targetPathwayId,
    generateExtraPractice,
  ).catch(() => {});

  res.status(202).json({ generationId: genId, status: "queued" });
});

router.get("/generation/:id/status", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  const gen = await getGenerationJob(req.params.id as string);
  if (!gen) { res.status(404).json({ error: "Not found" }); return; }
  if (gen.userId !== userId) { res.status(403).json({ error: "Forbidden" }); return; }

  res.json({
    generationId: gen.id,
    status: gen.status,
    progress: gen.progress,
    pathwayId: gen.pathwayId,
    title: gen.title,
    updatedAt: gen.updatedAt,
    error: gen.error,
  });
});

router.get("/generation/:id/result", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  const gen = await getGenerationJob(req.params.id as string);
  if (!gen) { res.status(404).json({ error: "Not found" }); return; }
  if (gen.userId !== userId) { res.status(403).json({ error: "Forbidden" }); return; }
  if (gen.status !== "ready") {
    res.status(202).json({ status: gen.status, progress: gen.progress, error: gen.error });
    return;
  }
  res.json({ generationId: gen.id, status: "ready", pathwayId: gen.pathwayId });
});

export default router;
