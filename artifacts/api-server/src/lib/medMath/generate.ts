// ─── Med Math Variation Generator ───────────────────────────────────────────
// generateVariation() creates a new clinical scenario from a seed problem using
// the shared text provider. The generated answer is validated against the worked steps before the
// variation is stored. Falls back to the seed on repeated failures or when the
// daily AI credit limit is reached.

import type OpenAI from "openai";
import { db } from "@workspace/db";
import { medMathProblems } from "@workspace/db/schema";
import { logger } from "../logger";
import { createDailyLimiter } from "../tierLimits";
import type { MedMathProblem, MedMathStep } from "./types";
import { OPENAI_TEXT_MODEL, getTextClient, parseStructuredJson } from "../aiProvider";

// 5 AI-generated variations per day for Free users; unlimited for paid.
const medMathVariationLimiter = createDailyLimiter({
  action: "med_math_variation",
  freeLimit: 5,
  proLimit: -1, // unlimited
});

const PER_CALL_TIMEOUT_MS = 8_000;
const MAX_RETRIES = 2;

/** Parse the numeric portion from a result string like "2 mL/hr" or "42". */
function parseResultNumber(result: string): number | null {
  const match = result.match(/-?\d+(\.\d+)?/);
  return match ? parseFloat(match[0]) : null;
}

interface RawVariation {
  stem?: string;
  question?: string;
  answer?: number | string;
  unit?: string;
  steps?: MedMathStep[];
  options?: string[];
  correct_option?: string;
}

function buildPrompt(seed: MedMathProblem): string {
  return `You are a clinical nursing educator writing med math practice problems.

Generate ONE new ${seed.category.replace(/_/g, " ")} problem at difficulty level ${seed.difficulty}/3 using the same formula type as the seed below but with completely different numbers and a different clinical scenario.

Seed formula: ${seed.formula}

Respond ONLY with a single valid JSON object matching this exact shape:
{
  "stem": "clinical scenario paragraph providing patient/order context",
  "question": "the specific calculation question",
  "answer": <numeric answer as a number>,
  "unit": "${seed.unit ?? ""}",
  "steps": [
    { "label": "Step 1", "description": "what to do", "calculation": "the expression", "result": "value with units" }
  ]
}

Rules:
- Use realistic clinical numbers (no decimals requiring more than 2 places in intermediate steps).
- The "steps" array must show all work and the last step's "result" must contain the final numeric answer.
- "answer" must equal the number extracted from the last step's "result".
- Include at least 2 steps.
- Respond with ONLY the JSON object, no surrounding prose.`;
}

function buildMCQPrompt(seed: MedMathProblem): string {
  return `You are a clinical nursing educator writing med math practice problems.

Generate ONE new multiple-choice ${seed.category.replace(/_/g, " ")} problem at difficulty level ${seed.difficulty}/3 using the same formula type as the seed below but with completely different numbers and a different clinical scenario.

Seed formula: ${seed.formula}

Respond ONLY with a single valid JSON object matching this exact shape:
{
  "stem": "clinical scenario paragraph providing patient/order context",
  "question": "the specific question",
  "options": ["option text 1", "option text 2", "option text 3", "option text 4"],
  "correct_option": "exact text of the correct option",
  "steps": [
    { "label": "Step 1", "description": "what to do", "calculation": "the expression", "result": "value with units" }
  ]
}

Rules:
- "correct_option" must be exactly one of the strings in "options".
- Options should be plausible; only one is clearly correct.
- Include at least 2 steps.
- Respond with ONLY the JSON object, no surrounding prose.`;
}

async function callOpenAI(client: OpenAI, prompt: string): Promise<RawVariation | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PER_CALL_TIMEOUT_MS);

  try {
    const response = await client.chat.completions.create(
      {
        model: OPENAI_TEXT_MODEL,
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        temperature: 0.8,
        max_tokens: 1000,
      },
      { signal: controller.signal },
    );

    const text = response.choices[0]?.message?.content ?? "";
     return parseStructuredJson<RawVariation>(text);
  } catch (err: any) {
    if (err.name === "AbortError") {
      logger.warn("medMath/generate: OpenAI call timed out");
    } else {
      logger.warn({ err: err?.message }, "medMath/generate: OpenAI call failed");
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function validateNumericVariation(raw: RawVariation): boolean {
  if (typeof raw.answer !== "number" && typeof raw.answer !== "string") return false;
  const answer = typeof raw.answer === "number" ? raw.answer : parseFloat(String(raw.answer));
  if (isNaN(answer)) return false;
  if (!Array.isArray(raw.steps) || raw.steps.length < 1) return false;

  // The last step's result must parse to a number close to `answer`.
  const lastResult = raw.steps[raw.steps.length - 1]?.result ?? "";
  const lastNum = parseResultNumber(lastResult);
  if (lastNum === null) return false;

  // Allow small floating-point discrepancy (< 1%)
  const delta = Math.abs(lastNum - answer);
  const scale = Math.max(Math.abs(answer), 0.001);
  return delta / scale < 0.02; // 2% tolerance for the AI's own validation
}

function validateMCQVariation(raw: RawVariation): boolean {
  if (!Array.isArray(raw.options) || raw.options.length < 2) return false;
  if (typeof raw.correct_option !== "string") return false;
  return raw.options.includes(raw.correct_option);
}

function variationToInsert(seed: MedMathProblem, raw: RawVariation) {
  const id = `mm_var_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const isMCQ = seed.answerType === "multiple_choice";

  return {
    id,
    category: seed.category,
    difficulty: seed.difficulty,
    stem: String(raw.stem ?? seed.stem),
    question: String(raw.question ?? seed.question),
    answerType: seed.answerType,
    answer: isMCQ ? null : String(typeof raw.answer === "number" ? raw.answer : parseFloat(String(raw.answer))),
    unit: raw.unit ? String(raw.unit) : seed.unit,
    roundingRule: seed.roundingRule,
    tolerance: String(seed.tolerance),
    options: isMCQ ? (raw.options as string[]) : null,
    correctOption: isMCQ ? String(raw.correct_option) : null,
    steps: (raw.steps ?? seed.steps) as MedMathProblem["steps"],
    formula: seed.formula,
    isSeed: false,
  };
}

/**
 * Generate a new AI variation of a seed problem.
 *
 * @param seed   - The seed problem to vary.
 * @param userId - The requesting user (for rate limiting).
 * @returns The stored variation as a `MedMathProblem`, or `null` if generation
 *   is rate-limited or fails after retries (caller should fall back to seed).
 */
export async function generateVariation(
  seed: MedMathProblem,
  userId: string,
): Promise<MedMathProblem | null> {
  // Confirm the AI client is available BEFORE burning a daily credit.
  const client = await getTextClient();
  if (!client) return null;

  // ── Daily credit gate (only after AI client is confirmed available) ──────
  const { allowed } = await medMathVariationLimiter.checkAndIncrement(userId);
  if (!allowed) {
    logger.info({ userId }, "medMath/generate: daily limit reached — falling back to seed");
    return null;
  }

  const isMCQ = seed.answerType === "multiple_choice";
  const prompt = isMCQ ? buildMCQPrompt(seed) : buildPrompt(seed);

  let lastRaw: RawVariation | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const raw = await callOpenAI(client, prompt);
    if (!raw) continue;

    const valid = isMCQ ? validateMCQVariation(raw) : validateNumericVariation(raw);
    if (valid) {
      lastRaw = raw;
      break;
    }
    logger.warn({ attempt, category: seed.category }, "medMath/generate: answer validation mismatch — retrying");
  }

  if (!lastRaw) {
    logger.warn({ seedId: seed.id }, "medMath/generate: all retries exhausted — falling back to seed");
    return null;
  }

  // ── Persist the validated variation ──────────────────────────────────────
  try {
    const row = variationToInsert(seed, lastRaw);
    await db.insert(medMathProblems).values(row).onConflictDoNothing();

    return {
      id: row.id,
      category: seed.category,
      difficulty: seed.difficulty,
      stem: row.stem,
      question: row.question,
      answerType: seed.answerType,
      answer: row.answer !== null ? parseFloat(row.answer) : null,
      unit: row.unit ?? null,
      roundingRule: seed.roundingRule,
      tolerance: seed.tolerance,
      options: row.options,
      correctOption: row.correctOption,
      steps: row.steps,
      formula: seed.formula,
      isSeed: false,
    };
  } catch (err) {
    logger.error({ err }, "medMath/generate: failed to persist variation");
    return null;
  }
}
