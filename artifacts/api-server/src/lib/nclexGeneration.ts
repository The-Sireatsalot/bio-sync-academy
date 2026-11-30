// AI-powered NCLEX question generation + per-question "Breakdown" (CJMM
// walkthrough) generation. Mirrors the AI-with-fallback pattern used in
// generation.ts / extraPractice.ts: every AI call is wrapped so a failure or
// unavailable integration always degrades to a deterministic template rather
// than failing the request.

import type OpenAI from "openai";
import { logger } from "./logger";
import type { NgnQuestionType } from "./nclexTypes";
import { OPENAI_TEXT_MODEL, getTextClient, parseStructuredJson } from "./aiProvider";

export const CATEGORY_SLUGS = [
  "pharmacology",
  "fundamentals",
  "med-surg",
  "maternal-child",
  "pediatrics",
  "mental-health",
  "prioritization",
  "cardiac",
  "respiratory",
  "neurological",
] as const;
export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const CJMM_SKILLS = [
  "Recognize Cues",
  "Analyze Cues",
  "Prioritize Hypotheses",
  "Generate Solutions",
  "Take Action",
  "Evaluate Outcomes",
] as const;

const PER_CALL_TIMEOUT_MS = 45_000;
const AI_CONCURRENCY = 3;

function isCategorySlug(v: unknown): v is CategorySlug {
  return typeof v === "string" && (CATEGORY_SLUGS as readonly string[]).includes(v);
}

function isDifficulty(v: unknown): v is Difficulty {
  return typeof v === "string" && (DIFFICULTIES as readonly string[]).includes(v);
}

function genId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ─── Per-type schema descriptions fed to the model ────────────────────────────

const TYPE_SCHEMA_JSON: Record<NgnQuestionType, string> = {
  "multiple-choice": `{ "stem": string, "options": ["A. ...","B. ...","C. ...","D. ..."] (exactly 4), "correct": "A"|"B"|"C"|"D", "rationale": string }`,
  "select-all": `{ "stem": string, "options": ["A. ...", ... 5-6 options], "correct": ["A","C", ...] (2-4 correct letters), "rationale": string }`,
  "bow-tie": `{ "stem": string, "bowTie": { "conditions": { "options": ["A. ...", ... 4-5], "correct": ["A","B"], "pick": 2 }, "action": { "options": ["A. ...", ... 4-5], "correct": ["A"], "pick": 1 }, "parameters": { "options": ["A. ...", ... 4-5], "correct": ["A","B"], "pick": 2 } }, "rationale": string }`,
  cloze: `{ "stem": string, "cloze": { "template": "sentence with {{blank1}} and {{blank2}} placeholders", "blanks": [{ "id": "blank1", "choices": ["opt1","opt2","opt3"], "correct": "opt1" }, ... 2-3 blanks] }, "rationale": string }`,
  "drag-drop": `{ "stem": string, "dragDrop": { "items": [{ "id": "step1", "text": "..." }, ... 4-6 steps presented out of order], "correctOrder": ["step1","step2", ...] }, "rationale": string }`,
  trend: `{ "stem": string, "trend": { "metricLabel": "e.g. Heart Rate", "unit": "e.g. bpm", "timeline": [{ "time": "0800", "value": 88 }, ... 3-5 points], "options": ["A. ...", ... 4], "correct": "A" }, "rationale": string }`,
  hotspot: `{ "stem": string, "hotspot": { "diagramLabel": "short description of the simplified body diagram", "regions": [{ "id": "r1", "label": "Right Upper Quadrant", "x": 30, "y": 40 }, ... 4-6 regions with x/y percentages 0-100], "correctRegionId": "r1" }, "rationale": string }`,
  "case-study": `{ "stem": "the case study scenario/unfolding-case narrative", "caseStudy": { "tabs": [{ "id": "t1", "title": "Nurses Notes", "content": "..." }, ... 2-3 tabs], "subQuestions": [ (2-3 sub-questions, each EITHER a multiple-choice or select-all object matching those schemas but WITHOUT their own "rationale" field required — include it anyway for completeness) ] }, "rationale": string }`,
  med_math: `{ "stem": string (clinical scenario — patient name, weight/age if relevant, ordered medication + dose, route, available concentration), "question": string (precise calculation question, e.g. "Calculate the infusion rate in mL/hr."), "formula": string (e.g. "Rate (mL/hr) = (Dose × Weight) / Concentration"), "steps": [ { "label": "Step 1", "description": "what the student does in this step", "calculation": "the arithmetic expression", "result": "value with unit" }, ... 2-4 calculation steps, FOLLOWED BY a mandatory final step with label "Round" or "Apply Rounding Rule" whose description states the rounding rule applied (e.g. "whole number — infusion pumps accept only whole mL/hr"), calculation shows the pre-rounded value, and result shows the final rounded answer ], "answer": number (the final numeric answer — MUST match the rounded result in the Round step, use clean realistic values), "unit": string (e.g. "mL/hr", "tablets", "mL"), "roundingRule": "whole"|"one_decimal"|"two_decimal", "tolerance": number (acceptable delta, e.g. 1 for whole numbers or 0.1 for one decimal), "rationale": string (2-3 sentences explaining the formula, why the answer matters clinically, a common mistake, AND one sentence naming the rounding rule applied and why it is required in clinical practice) }`,
};

function typeInstructions(type: NgnQuestionType): string {
  return `Generate exactly ONE NGN NCLEX question of type "${type}" as a single JSON object (not wrapped in an array), matching this shape exactly:\n${TYPE_SCHEMA_JSON[type]}\n\nRules:\n- "rationale" must be 2-4 sentences of clinical reasoning explaining the correct answer(s).\n- Never leave placeholder text — every field must be fully written out.\n- Base the scenario on realistic nursing practice at the requested difficulty level.\nRespond with ONLY the JSON object, no surrounding prose.`;
}

// ─── Validation (never trust the model's output shape) ───────────────────────

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function validateGenerated(type: NgnQuestionType, raw: any): boolean {
  if (!raw || !isNonEmptyString(raw.stem) || !isNonEmptyString(raw.rationale)) return false;
  switch (type) {
    case "multiple-choice":
      return Array.isArray(raw.options) && raw.options.length === 4 && ["A", "B", "C", "D"].includes(raw.correct);
    case "select-all":
      return Array.isArray(raw.options) && raw.options.length >= 4 && Array.isArray(raw.correct) && raw.correct.length >= 1;
    case "bow-tie": {
      const parts = raw.bowTie;
      if (!parts) return false;
      return ["conditions", "action", "parameters"].every(k =>
        Array.isArray(parts[k]?.options) && Array.isArray(parts[k]?.correct) && typeof parts[k]?.pick === "number"
      );
    }
    case "cloze":
      return isNonEmptyString(raw.cloze?.template) && Array.isArray(raw.cloze?.blanks) && raw.cloze.blanks.length >= 1;
    case "drag-drop":
      return Array.isArray(raw.dragDrop?.items) && Array.isArray(raw.dragDrop?.correctOrder)
        && raw.dragDrop.items.length === raw.dragDrop.correctOrder.length;
    case "trend":
      return Array.isArray(raw.trend?.timeline) && Array.isArray(raw.trend?.options) && isNonEmptyString(raw.trend?.correct);
    case "hotspot":
      return Array.isArray(raw.hotspot?.regions) && raw.hotspot.regions.length >= 2 && isNonEmptyString(raw.hotspot?.correctRegionId);
    case "case-study":
      return Array.isArray(raw.caseStudy?.tabs) && Array.isArray(raw.caseStudy?.subQuestions) && raw.caseStudy.subQuestions.length >= 1;
    case "med_math": {
      const VALID_ROUNDING_RULES = ["whole", "one_decimal", "two_decimal"];
      if (!isNonEmptyString(raw.stem) || !isNonEmptyString(raw.question) ||
          !isNonEmptyString(raw.formula) || !isNonEmptyString(raw.unit) ||
          typeof raw.answer !== "number" || typeof raw.tolerance !== "number" ||
          !VALID_ROUNDING_RULES.includes(raw.roundingRule) ||
          !Array.isArray(raw.steps) || raw.steps.length < 2 ||
          !isNonEmptyString(raw.rationale)) return false;
      // Every step must have non-empty label, description, calculation, and result.
      const allStepsValid = raw.steps.every(
        (s: any) => isNonEmptyString(s?.label) && isNonEmptyString(s?.description) &&
                    isNonEmptyString(s?.calculation) && isNonEmptyString(s?.result),
      );
      if (!allStepsValid) return false;
      // The LAST step must be the rounding step.
      const lastStep = raw.steps[raw.steps.length - 1];
      return /round/i.test(lastStep?.label ?? "");
    }
    default:
      return false;
  }
}

// ─── Deterministic fallback builders (always produce a valid question) ───────

function fallbackStem(topic: string, category: string): string {
  const focus = topic || category.replace(/-/g, " ");
  return `A nurse is caring for a patient related to ${focus}. Based on current best practice, which action should the nurse prioritize?`;
}

function buildFallback(type: NgnQuestionType, category: CategorySlug, difficulty: Difficulty, topic: string): any {
  const stem = fallbackStem(topic, category);
  const rationale = `This reflects safe, evidence-based nursing practice for ${topic || category.replace(/-/g, " ")}. Review your course materials on this topic — this is a template question generated because AI content was unavailable.`;
  const meta = { id: genId(`fb_${type.replace(/-/g, "")}`), type, category, difficulty };

  switch (type) {
    case "multiple-choice":
      return {
        ...meta,
        stem,
        options: [
          "A. Delay assessment until the next scheduled round",
          "B. Perform a focused assessment and notify the provider of significant findings",
          "C. Document the finding without further action",
          "D. Ask a colleague to follow up later",
        ],
        correct: "B",
        rationale,
      };
    case "select-all":
      return {
        ...meta,
        stem,
        options: [
          "A. Perform a focused assessment",
          "B. Notify the provider of significant findings",
          "C. Document findings accurately",
          "D. Ignore subtle changes in condition",
          "E. Delegate the assessment without review",
        ],
        correct: ["A", "B", "C"],
        rationale,
      };
    case "bow-tie":
      return {
        ...meta,
        stem,
        bowTie: {
          conditions: { options: ["A. Risk for injury", "B. Risk for infection", "C. Risk for impaired mobility", "D. Risk for anxiety"], correct: ["A", "B"], pick: 2 },
          action: { options: ["A. Perform focused assessment and notify provider", "B. Delay intervention", "C. Document only", "D. Delegate without follow-up"], correct: ["A"], pick: 1 },
          parameters: { options: ["A. Vital signs trend", "B. Patient-reported symptoms", "C. Lab values", "D. Unrelated chart notes"], correct: ["A", "B"], pick: 2 },
        },
        rationale,
      };
    case "cloze":
      return {
        ...meta,
        stem,
        cloze: {
          template: `The priority nursing action related to ${topic || category.replace(/-/g, " ")} is to {{action}}, and the nurse should monitor {{monitor}} to evaluate the outcome.`,
          blanks: [
            { id: "action", choices: ["perform a focused assessment", "wait until next shift", "ignore the finding"], correct: "perform a focused assessment" },
            { id: "monitor", choices: ["relevant vital signs and symptoms", "unrelated documentation", "visitor logs"], correct: "relevant vital signs and symptoms" },
          ],
        },
        rationale,
      };
    case "drag-drop":
      return {
        ...meta,
        stem: `Place the following nursing actions related to ${topic || category.replace(/-/g, " ")} in the correct priority order.`,
        dragDrop: {
          items: [
            { id: "step1", text: "Assess the patient" },
            { id: "step2", text: "Identify the priority problem" },
            { id: "step3", text: "Implement the appropriate intervention" },
            { id: "step4", text: "Evaluate the patient's response" },
          ],
          correctOrder: ["step1", "step2", "step3", "step4"],
        },
        rationale,
      };
    case "trend":
      return {
        ...meta,
        stem: `Review the trend below for a patient related to ${topic || category.replace(/-/g, " ")}. Which action should the nurse take?`,
        trend: {
          metricLabel: "Vital Sign Trend",
          unit: "value",
          timeline: [
            { time: "0800", value: 72 },
            { time: "1000", value: 78 },
            { time: "1200", value: 90 },
          ],
          options: [
            "A. Continue routine monitoring",
            "B. Perform focused assessment and notify the provider",
            "C. Document and wait until tomorrow",
            "D. Discontinue monitoring",
          ],
          correct: "B",
        },
        rationale,
      };
    case "hotspot":
      return {
        ...meta,
        stem: `Identify the region most relevant to a patient concern related to ${topic || category.replace(/-/g, " ")}.`,
        hotspot: {
          diagramLabel: "Simplified body diagram",
          regions: [
            { id: "r1", label: "Right Upper Quadrant", x: 30, y: 40 },
            { id: "r2", label: "Left Upper Quadrant", x: 70, y: 40 },
            { id: "r3", label: "Right Lower Quadrant", x: 30, y: 65 },
            { id: "r4", label: "Left Lower Quadrant", x: 70, y: 65 },
          ],
          correctRegionId: "r1",
        },
        rationale,
      };
    case "case-study":
      return {
        ...meta,
        stem: `A patient is admitted with a concern related to ${topic || category.replace(/-/g, " ")}. Review the case details in the tabs below.`,
        caseStudy: {
          tabs: [
            { id: "t1", title: "Nurses Notes", content: `Patient presents with findings related to ${topic || category.replace(/-/g, " ")}. Vital signs stable. Further assessment ongoing.` },
            { id: "t2", title: "Vital Signs", content: "T 98.6F, HR 82, RR 18, BP 122/78, SpO2 97% RA" },
          ],
          subQuestions: [
            {
              id: genId("cs_sub"),
              type: "multiple-choice",
              category,
              difficulty,
              stem: fallbackStem(topic, category),
              options: [
                "A. Delay assessment until the next scheduled round",
                "B. Perform a focused assessment and notify the provider of significant findings",
                "C. Document the finding without further action",
                "D. Ask a colleague to follow up later",
              ],
              correct: "B",
              rationale,
            },
          ],
        },
        rationale,
      };
    case "med_math":
      return {
        ...meta,
        stem: "A provider orders acetaminophen 650 mg PO for a patient in pain. The medication is available as 325 mg per tablet.",
        question: "How many tablets should the nurse administer?",
        formula: "Tablets = Ordered dose ÷ Dose per tablet",
        steps: [
          {
            label: "Step 1",
            description: "Identify the ordered dose and available dose per tablet",
            calculation: "Ordered: 650 mg | Available: 325 mg/tablet",
            result: "Known values identified",
          },
          {
            label: "Step 2",
            description: "Divide ordered dose by available dose per tablet",
            calculation: "650 mg ÷ 325 mg/tablet",
            result: "2 tablets (pre-round)",
          },
          {
            label: "Round",
            description: "Apply rounding rule: whole number — tablets are dispensed as whole units; a result of 2.0 rounds to 2 tablets",
            calculation: "2.0 → round to nearest whole tablet",
            result: "2 tablets",
          },
        ],
        answer: 2,
        unit: "tablets",
        roundingRule: "whole",
        tolerance: 0,
        rationale: `The nurse divides the ordered dose (650 mg) by the strength per tablet (325 mg) to get 2 tablets. This is a straightforward ratio calculation. A common mistake is confusing dose per tablet with total dose — always identify both clearly before calculating. Rounding rule: whole number — tablets cannot be split for this formulation, so the result must be a whole number; the pre-rounded value is exactly 2.0, which rounds to 2 tablets.`,
      };
    default:
      throw new Error(`Unsupported type: ${type}`);
  }
}

// ─── AI-backed single-question generation with fallback ──────────────────────

async function generateOne(
  aiClient: OpenAI | null,
  type: NgnQuestionType,
  category: CategorySlug,
  difficulty: Difficulty,
  topic: string,
  contextText?: string,
): Promise<{ question: any; usedAi: boolean }> {
  const fallback = () => ({ question: buildFallback(type, category, difficulty, topic), usedAi: false });

  if (!aiClient) return fallback();

  try {
    const userPrompt = [
      `Category: ${category}`,
      `Difficulty: ${difficulty}`,
      topic ? `Topic focus: ${topic}` : null,
      contextText ? `Source material (context only — do not copy verbatim):\n${contextText.slice(0, 6000)}` : null,
    ].filter(Boolean).join("\n");

    const completion = await aiClient.chat.completions.create(
      {
        model: OPENAI_TEXT_MODEL,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: typeInstructions(type) },
          { role: "user", content: userPrompt },
        ],
      },
      { timeout: PER_CALL_TIMEOUT_MS, maxRetries: 1 },
    );

    const raw = parseStructuredJson<Record<string, any>>(completion.choices[0]?.message?.content);
    if (!validateGenerated(type, raw)) {
      logger.warn({ type, category }, "nclexGeneration: AI output failed validation, using fallback");
      return fallback();
    }

    const question: any = {
      id: genId(`ai_${type.replace(/-/g, "")}`),
      type,
      category,
      difficulty,
      ...raw,
    };

    // Case-study sub-questions need ids + category/difficulty tagging too.
    if (type === "case-study" && Array.isArray(question.caseStudy?.subQuestions)) {
      question.caseStudy.subQuestions = question.caseStudy.subQuestions.map((sub: any, i: number) => ({
        id: genId(`ai_cssub_${i}`),
        category,
        difficulty,
        type: Array.isArray(sub.correct) ? "select-all" : "multiple-choice",
        ...sub,
      }));
    }

    return { question, usedAi: true };
  } catch (err: any) {
    logger.warn({ err: err?.message, type }, "nclexGeneration: AI call failed, using fallback");
    return fallback();
  }
}

export interface GenerateQuestionsParams {
  types: NgnQuestionType[];
  difficulty?: string;
  category?: string;
  topic?: string;
  count: number;
  contextText?: string;
}

export interface GenerateQuestionsResult {
  questions: any[];
  aiUsedCount: number;
  fallbackUsedCount: number;
}

export async function generateQuestions(params: GenerateQuestionsParams): Promise<GenerateQuestionsResult> {
  const types: NgnQuestionType[] = params.types.length > 0 ? params.types : ["multiple-choice"];
  const difficulty: Difficulty = isDifficulty(params.difficulty) ? params.difficulty : "medium";
  const category: CategorySlug = isCategorySlug(params.category) ? params.category : "prioritization";
  const topic = (params.topic ?? "").trim().slice(0, 200);
  const count = Math.max(1, Math.min(8, Math.floor(params.count) || 1));

  const aiClient = await getTextClient();

  const units = Array.from({ length: count }, (_, i) => types[i % types.length]);
  const results: Array<{ question: any; usedAi: boolean }> = new Array(units.length);

  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(AI_CONCURRENCY, units.length) }, async () => {
    while (nextIdx < units.length) {
      const i = nextIdx++;
      results[i] = await generateOne(aiClient, units[i], category, difficulty, topic, params.contextText);
    }
  });
  await Promise.all(workers);

  return {
    questions: results.map(r => r.question),
    aiUsedCount: results.filter(r => r.usedAi).length,
    fallbackUsedCount: results.filter(r => !r.usedAi).length,
  };
}

// ─── Breakdown (CJMM 6-skill walkthrough) ─────────────────────────────────────

export interface QuestionBreakdown {
  stem: string;
  specificPrompt: string;
  skills: { skill: string; explanation: string }[];
}

const BREAKDOWN_SYSTEM_PROMPT = `You are MAIA, an expert NCLEX tutor. Given an NCLEX question (stem, options/structure, correct answer, and rationale), produce a Clinical Judgment Measurement Model (CJMM) breakdown to help a nursing student understand HOW to reason through it, not just the answer.

Respond ONLY with valid JSON matching this schema:
{
  "specificPrompt": "string — a single sentence naming exactly what this question is really asking the student to determine",
  "skills": [
    { "skill": "Recognize Cues", "explanation": "1-2 sentences applied to THIS question" },
    { "skill": "Analyze Cues", "explanation": "1-2 sentences applied to THIS question" },
    { "skill": "Prioritize Hypotheses", "explanation": "1-2 sentences applied to THIS question" },
    { "skill": "Generate Solutions", "explanation": "1-2 sentences applied to THIS question" },
    { "skill": "Take Action", "explanation": "1-2 sentences applied to THIS question" },
    { "skill": "Evaluate Outcomes", "explanation": "1-2 sentences applied to THIS question" }
  ]
}
All 6 skills must be present in this exact order. Ground every explanation in the specific scenario given — never write generic filler.`;

function buildFallbackBreakdown(stem: string, rationale: string, category: string): QuestionBreakdown {
  const focus = category.replace(/-/g, " ");
  return {
    stem,
    specificPrompt: `This question is asking you to determine the priority nursing action related to ${focus}.`,
    skills: [
      { skill: "Recognize Cues", explanation: "Identify the relevant clinical data presented in the stem — vital signs, symptoms, history, or context clues that matter for this scenario." },
      { skill: "Analyze Cues", explanation: "Group the cues together and consider what condition or risk they point to, ruling out distractors that don't fit the full picture." },
      { skill: "Prioritize Hypotheses", explanation: "Rank the possible concerns by urgency — using frameworks like ABC (airway/breathing/circulation) or Maslow's hierarchy when relevant." },
      { skill: "Generate Solutions", explanation: "Consider the range of nursing actions available and which ones directly address the highest-priority concern." },
      { skill: "Take Action", explanation: `Select the option that reflects the safest, most immediate nursing action: ${rationale.slice(0, 160)}` },
      { skill: "Evaluate Outcomes", explanation: "Determine what finding would confirm the intervention worked, and what would signal it needs to be escalated further." },
    ],
  };
}

export async function generateBreakdown(question: {
  stem: string;
  rationale: string;
  category: string;
  type: string;
}): Promise<QuestionBreakdown> {
  const fallback = () => buildFallbackBreakdown(question.stem, question.rationale, question.category);
  const aiClient = await getTextClient();
  if (!aiClient) return fallback();

  try {
    const completion = await aiClient.chat.completions.create(
      {
        model: OPENAI_TEXT_MODEL,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: BREAKDOWN_SYSTEM_PROMPT },
          {
            role: "user",
            content: `Question type: ${question.type}\nCategory: ${question.category}\nStem: ${question.stem}\nRationale: ${question.rationale}`,
          },
        ],
      },
      { timeout: PER_CALL_TIMEOUT_MS, maxRetries: 1 },
    );

    const raw = parseStructuredJson<Record<string, any>>(completion.choices[0]?.message?.content);
    const skills = Array.isArray(raw.skills) ? raw.skills : [];
    const valid = isNonEmptyString(raw.specificPrompt)
      && skills.length === 6
      && skills.every((s: any) => isNonEmptyString(s?.skill) && isNonEmptyString(s?.explanation));

    if (!valid) {
      logger.warn({ category: question.category }, "nclexGeneration: breakdown AI output failed validation, using fallback");
      return fallback();
    }

    return { stem: question.stem, specificPrompt: raw.specificPrompt, skills };
  } catch (err: any) {
    logger.warn({ err: err?.message }, "nclexGeneration: breakdown AI call failed, using fallback");
    return fallback();
  }
}
