/**
 * NCLEX Question Bank Generation Script
 *
 * Generates questions to grow the bank from 410 → 10,000 questions.
 * Resumable: tracks progress in scripts/generation-progress.json.
 * Sub-cell resumable: can continue from within a partially-completed cell.
 *
 * Usage:
 *   pnpm generate-bank                  # full run
 *   pnpm generate-bank --dry-run        # print plan, no API calls
 *   pnpm generate-bank --limit 100      # generate at most N questions this run
 *   pnpm generate-bank --resume         # resume from last checkpoint
 */

import OpenAI from "openai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// ─── Paths ─────────────────────────────────────────────────────────────────

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.resolve(__dirname, "../data/nclex-questions.json");
const PROGRESS_PATH = path.resolve(__dirname, "generation-progress.json");

// ─── Target distribution ────────────────────────────────────────────────────

type QuestionType =
  | "multiple-choice"
  | "select-all"
  | "case-study"
  | "bow-tie"
  | "cloze"
  | "drag-drop"
  | "trend"
  | "hotspot";

type Category =
  | "med-surg"
  | "pharmacology"
  | "fundamentals"
  | "maternal-child"
  | "pediatrics"
  | "mental-health"
  | "prioritization"
  | "cardiac"
  | "respiratory"
  | "neurological";

type Difficulty = "easy" | "medium" | "hard";

const TYPE_TARGETS: Record<QuestionType, number> = {
  "multiple-choice": 3500,
  "select-all": 1250,
  "case-study": 1250,
  "bow-tie": 875,
  cloze: 875,
  "drag-drop": 875,
  trend: 875,
  hotspot: 500,
};

const CATEGORY_TARGETS: Record<Category, number> = {
  "med-surg": 1500,
  pharmacology: 1200,
  fundamentals: 1000,
  "maternal-child": 900,
  pediatrics: 900,
  "mental-health": 900,
  prioritization: 900,
  cardiac: 900,
  respiratory: 900,
  neurological: 900,
};

// Difficulty distribution: 5% easy, 40% medium, 55% hard
const DIFFICULTY_RATIOS: Record<Difficulty, number> = {
  easy: 0.05,
  medium: 0.40,
  hard: 0.55,
};

// ─── Schema / validation ────────────────────────────────────────────────────

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function validateGenerated(type: QuestionType, raw: any): boolean {
  if (!raw || !isNonEmptyString(raw.stem) || !isNonEmptyString(raw.rationale)) return false;
  switch (type) {
    case "multiple-choice":
      return Array.isArray(raw.options) && raw.options.length === 4 && ["A", "B", "C", "D"].includes(raw.correct);
    case "select-all":
      return Array.isArray(raw.options) && raw.options.length >= 4 && Array.isArray(raw.correct) && raw.correct.length >= 1;
    case "bow-tie": {
      const parts = raw.bowTie;
      if (!parts) return false;
      return ["conditions", "action", "parameters"].every(
        (k) => Array.isArray(parts[k]?.options) && Array.isArray(parts[k]?.correct) && typeof parts[k]?.pick === "number"
      );
    }
    case "cloze":
      return isNonEmptyString(raw.cloze?.template) && Array.isArray(raw.cloze?.blanks) && raw.cloze.blanks.length >= 1;
    case "drag-drop":
      return (
        Array.isArray(raw.dragDrop?.items) &&
        Array.isArray(raw.dragDrop?.correctOrder) &&
        raw.dragDrop.items.length === raw.dragDrop.correctOrder.length
      );
    case "trend":
      return (
        Array.isArray(raw.trend?.timeline) && Array.isArray(raw.trend?.options) && isNonEmptyString(raw.trend?.correct)
      );
    case "hotspot":
      return (
        Array.isArray(raw.hotspot?.regions) &&
        raw.hotspot.regions.length >= 2 &&
        isNonEmptyString(raw.hotspot?.correctRegionId)
      );
    case "case-study":
      return (
        Array.isArray(raw.caseStudy?.tabs) &&
        Array.isArray(raw.caseStudy?.subQuestions) &&
        raw.caseStudy.subQuestions.length >= 1
      );
    default:
      return false;
  }
}

// ─── Prompt building ────────────────────────────────────────────────────────

const TYPE_SCHEMA_JSON: Record<QuestionType, string> = {
  "multiple-choice": `{ "stem": string, "options": ["A. ...","B. ...","C. ...","D. ..."] (exactly 4), "correct": "A"|"B"|"C"|"D", "rationale": string }`,
  "select-all": `{ "stem": string, "options": ["A. ...", ... 5-6 options], "correct": ["A","C", ...] (2-4 correct letters), "rationale": string }`,
  "bow-tie": `{ "stem": string, "bowTie": { "conditions": { "options": ["A. ...", ... 4-5], "correct": ["A","B"], "pick": 2 }, "action": { "options": ["A. ...", ... 4-5], "correct": ["A"], "pick": 1 }, "parameters": { "options": ["A. ...", ... 4-5], "correct": ["A","B"], "pick": 2 } }, "rationale": string }`,
  cloze: `{ "stem": string, "cloze": { "template": "sentence with {{blank1}} and {{blank2}} placeholders", "blanks": [{ "id": "blank1", "choices": ["opt1","opt2","opt3"], "correct": "opt1" }, ... 2-3 blanks] }, "rationale": string }`,
  "drag-drop": `{ "stem": string, "dragDrop": { "items": [{ "id": "step1", "text": "..." }, ... 4-6 steps presented out of order], "correctOrder": ["step1","step2", ...] }, "rationale": string }`,
  trend: `{ "stem": string, "trend": { "metricLabel": "e.g. Heart Rate", "unit": "e.g. bpm", "timeline": [{ "time": "0800", "value": 88 }, ... 3-5 points], "options": ["A. ...", ... 4], "correct": "A" }, "rationale": string }`,
  hotspot: `{ "stem": string, "hotspot": { "diagramLabel": "short description of the simplified body diagram", "regions": [{ "id": "r1", "label": "Right Upper Quadrant", "x": 30, "y": 40 }, ... 4-6 regions with x/y percentages 0-100], "correctRegionId": "r1" }, "rationale": string }`,
  "case-study": `{ "stem": "the case study scenario/unfolding-case narrative", "caseStudy": { "tabs": [{ "id": "t1", "title": "Nurses Notes", "content": "..." }, ... 2-3 tabs], "subQuestions": [ (2-3 sub-questions, each EITHER a multiple-choice or select-all object matching those schemas) ] }, "rationale": string }`,
};

function typeInstructions(type: QuestionType, count: number): string {
  if (count === 1) {
    return `Generate exactly ONE NGN NCLEX question of type "${type}" as a single JSON object (not wrapped in an array), matching this shape exactly:\n${TYPE_SCHEMA_JSON[type]}\n\nRules:\n- "rationale" must be 2-4 sentences of clinical reasoning explaining the correct answer(s).\n- Never leave placeholder text — every field must be fully written out.\n- Base the scenario on realistic nursing practice at the requested difficulty level.\n- Make each question unique and clinically distinct from common exam examples.\nRespond with ONLY the JSON object, no surrounding prose.`;
  }
  return `Generate exactly ${count} distinct NGN NCLEX questions of type "${type}". Return a JSON object with a single "questions" array containing ${count} items.\n\nEach item must match this shape:\n${TYPE_SCHEMA_JSON[type]}\n\nRules:\n- Each "rationale" must be 2-4 sentences of clinical reasoning explaining the correct answer(s).\n- Never leave placeholder text — every field must be fully written out.\n- Make each question clinically distinct from the others (different drugs, conditions, scenarios).\n- Base scenarios on realistic nursing practice at the requested difficulty level.\nRespond with ONLY the JSON object { "questions": [...] }, no surrounding prose.`;
}

// ─── Work queue building ────────────────────────────────────────────────────

interface WorkCell {
  type: QuestionType;
  category: Category;
  difficulty: Difficulty;
  target: number;
}

function buildWorkQueue(existing: any[]): WorkCell[] {
  const existingCounts: Map<string, number> = new Map();
  for (const q of existing) {
    const key = `${q.type || "multiple-choice"}::${q.category}::${q.difficulty || "medium"}`;
    existingCounts.set(key, (existingCounts.get(key) ?? 0) + 1);
  }

  const types = Object.keys(TYPE_TARGETS) as QuestionType[];
  const categories = Object.keys(CATEGORY_TARGETS) as Category[];
  const difficulties = Object.keys(DIFFICULTY_RATIOS) as Difficulty[];

  const TOTAL_TARGET = 10_000;
  const typeTotal = Object.values(TYPE_TARGETS).reduce((a, b) => a + b, 0);
  const catTotal = Object.values(CATEGORY_TARGETS).reduce((a, b) => a + b, 0);

  const cells: WorkCell[] = [];
  for (const type of types) {
    for (const category of categories) {
      const cellTarget = Math.round(
        TOTAL_TARGET * (TYPE_TARGETS[type] / typeTotal) * (CATEGORY_TARGETS[category] / catTotal)
      );
      for (const difficulty of difficulties) {
        const diffTarget = Math.round(cellTarget * DIFFICULTY_RATIOS[difficulty]);
        if (diffTarget <= 0) continue;
        const key = `${type}::${category}::${difficulty}`;
        const alreadyHave = existingCounts.get(key) ?? 0;
        const needed = Math.max(0, diffTarget - alreadyHave);
        if (needed > 0) {
          cells.push({ type, category, difficulty, target: needed });
        }
      }
    }
  }

  return cells;
}

// ─── OpenAI client ──────────────────────────────────────────────────────────

function createClient(): OpenAI {
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  if (!apiKey || !baseURL) {
    throw new Error(
      "AI_INTEGRATIONS_OPENAI_API_KEY and AI_INTEGRATIONS_OPENAI_BASE_URL must be set."
    );
  }
  return new OpenAI({ apiKey, baseURL });
}

// ─── Single question generation ─────────────────────────────────────────────

function genId(type: string): string {
  return `bank_${type.replace(/-/g, "")}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const BATCH_PER_CALL = 5; // questions per API call

async function generateBatch(
  client: OpenAI,
  type: QuestionType,
  category: Category,
  difficulty: Difficulty
): Promise<any[]> {
  try {
    const completion = await client.chat.completions.create(
      {
        model: "gpt-5-mini",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: typeInstructions(type, BATCH_PER_CALL) },
          {
            role: "user",
            content: `Category: ${category}\nDifficulty: ${difficulty}\nGenerate ${BATCH_PER_CALL} clinically accurate, unique NCLEX-style questions. Each must cover a different drug, condition, or scenario.`,
          },
        ],
      },
      { timeout: 60_000, maxRetries: 1 }
    );

    const raw = JSON.parse(completion.choices[0]?.message?.content ?? "{}");
    const items: any[] = Array.isArray(raw.questions) ? raw.questions : [];

    const valid: any[] = [];
    for (const item of items) {
      if (!validateGenerated(type, item)) continue;
      const question: any = { id: genId(type), type, category, difficulty, ...item };
      if (type === "case-study" && Array.isArray(question.caseStudy?.subQuestions)) {
        question.caseStudy.subQuestions = question.caseStudy.subQuestions.map((sub: any, i: number) => ({
          id: genId(`cssub${i}`),
          category,
          difficulty,
          type: Array.isArray(sub.correct) ? "select-all" : "multiple-choice",
          ...sub,
        }));
      }
      valid.push(question);
    }
    return valid;
  } catch (err: any) {
    process.stderr.write(`  [WARN] Batch call failed: ${err?.message?.slice(0, 80)}\n`);
    return [];
  }
}

// ─── Progress tracking ──────────────────────────────────────────────────────

interface Progress {
  completedCells: string[];          // fully done cell keys
  partialCells: Record<string, number>; // cellKey → count generated so far
  totalGenerated: number;
  totalFailures: number;
  startedAt: string;
  lastUpdatedAt: string;
}

function loadProgress(): Progress {
  if (fs.existsSync(PROGRESS_PATH)) {
    try {
      const p = JSON.parse(fs.readFileSync(PROGRESS_PATH, "utf-8"));
      // Back-compat: old format has no partialCells
      if (!p.partialCells) p.partialCells = {};
      return p;
    } catch {}
  }
  return {
    completedCells: [],
    partialCells: {},
    totalGenerated: 0,
    totalFailures: 0,
    startedAt: new Date().toISOString(),
    lastUpdatedAt: new Date().toISOString(),
  };
}

function saveProgress(p: Progress): void {
  p.lastUpdatedAt = new Date().toISOString();
  fs.writeFileSync(PROGRESS_PATH, JSON.stringify(p, null, 2));
}

// ─── File I/O helpers ────────────────────────────────────────────────────────

let pendingFlush: any[] = [];

function flushToFile(label?: string): void {
  if (pendingFlush.length === 0) return;
  let current: any[] = [];
  try {
    current = JSON.parse(fs.readFileSync(DATA_PATH, "utf-8"));
  } catch {}
  const updated = [...current, ...pendingFlush];
  fs.writeFileSync(DATA_PATH, JSON.stringify(updated, null, 2));
  console.log(`  💾 Flushed ${pendingFlush.length} → ${updated.length} total${label ? ` (${label})` : ""}`);
  pendingFlush = [];
}

// ─── Main ───────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const resume = args.includes("--resume");
  const limitIdx = args.indexOf("--limit");
  const limit = limitIdx >= 0 ? parseInt(args[limitIdx + 1], 10) : Infinity;
  const CONCURRENCY = 8;   // 8 concurrent API calls × 5 q/call = 40 q per wave
  const FLUSH_EVERY = 50;

  // Load existing
  let existing: any[] = [];
  try {
    existing = JSON.parse(fs.readFileSync(DATA_PATH, "utf-8"));
  } catch {}
  console.log(`\n📚 Existing questions: ${existing.length}`);

  const cells = buildWorkQueue(existing);
  const totalNeeded = cells.reduce((s, c) => s + c.target, 0);
  console.log(`📋 Work cells: ${cells.length}, total needed: ${totalNeeded}`);

  if (dryRun) {
    const byType: Record<string, number> = {};
    const byCat: Record<string, number> = {};
    const byDiff: Record<string, number> = {};
    for (const cell of cells) {
      byType[cell.type] = (byType[cell.type] ?? 0) + cell.target;
      byCat[cell.category] = (byCat[cell.category] ?? 0) + cell.target;
      byDiff[cell.difficulty] = (byDiff[cell.difficulty] ?? 0) + cell.target;
    }
    console.log("\n=== DRY RUN ===");
    console.log("By type:", byType);
    console.log("By category:", byCat);
    console.log("By difficulty:", byDiff);
    console.log(`\nTotal to generate: ${totalNeeded}`);
    return;
  }

  const progress = loadProgress();
  if (!resume) {
    // Fresh start or continuing without resume: keep existing progress intact
    // (don't wipe completed cells — idempotent by default)
  }
  const completedSet = new Set(progress.completedCells);

  console.log(`🔄 Progress: ${completedSet.size} cells done, ${progress.totalGenerated} generated so far`);

  const client = createClient();

  let thisRunGenerated = 0;
  let thisRunFailures = 0;

  for (let ci = 0; ci < cells.length; ci++) {
    if (thisRunGenerated >= limit) {
      console.log(`\n⏸  Limit of ${limit} reached. Run with --resume to continue.`);
      break;
    }

    const cell = cells[ci];
    const cellKey = `${cell.type}::${cell.category}::${cell.difficulty}`;

    // Skip fully done cells
    if (completedSet.has(cellKey)) continue;

    // Compute how many we still need for this cell (accounting for partial progress)
    const alreadyInCell = progress.partialCells[cellKey] ?? 0;
    const stillNeeded = Math.max(0, cell.target - alreadyInCell);
    if (stillNeeded === 0) {
      completedSet.add(cellKey);
      if (!progress.completedCells.includes(cellKey)) progress.completedCells.push(cellKey);
      continue;
    }

    const toGenerate = Math.min(stillNeeded, limit - thisRunGenerated);

    const cellDisplayIdx = ci + 1;
    console.log(
      `\n[${cellDisplayIdx}/${cells.length}] ${cell.type} | ${cell.category} | ${cell.difficulty}` +
      ` — need ${cell.target}, have ${alreadyInCell}, generating ${toGenerate}`
    );

    let cellGenerated = 0;
    let cellFailures = 0;

    // Each "wave" = CONCURRENCY parallel API calls, each returning up to BATCH_PER_CALL questions
    for (let i = 0; i < toGenerate; i += CONCURRENCY * BATCH_PER_CALL) {
      const callsNeeded = Math.ceil(Math.min(CONCURRENCY * BATCH_PER_CALL, toGenerate - i) / BATCH_PER_CALL);
      const wave = Array.from({ length: callsNeeded }, () =>
        generateBatch(client, cell.type, cell.category, cell.difficulty)
      );

      const batchResults = await Promise.all(wave);
      for (const questions of batchResults) {
        for (const q of questions) {
          pendingFlush.push(q);
          cellGenerated++;
          thisRunGenerated++;
          progress.totalGenerated++;
          if (cellGenerated >= toGenerate) break;
        }
        if (cellGenerated >= toGenerate) break;
      }

      const waveFailures = batchResults.filter(r => r.length === 0).length;
      cellFailures += waveFailures;
      thisRunFailures += waveFailures;

      // Update sub-cell progress
      progress.partialCells[cellKey] = alreadyInCell + cellGenerated;

      // Flush and save progress periodically
      if (pendingFlush.length >= FLUSH_EVERY) {
        flushToFile();
        saveProgress(progress);
      }

      process.stdout.write(
        `  ${cellGenerated}/${toGenerate} (${Math.round((cellGenerated / toGenerate) * 100)}%) cell: ${cellGenerated} ok, ${cellFailures} fail\r`
      );
    }

    console.log(`\n  ✓ Cell: ${cellGenerated} generated, ${cellFailures} failures`);

    // Mark cell complete if we generated all needed for this run
    if (alreadyInCell + cellGenerated >= cell.target) {
      completedSet.add(cellKey);
      if (!progress.completedCells.includes(cellKey)) progress.completedCells.push(cellKey);
      delete progress.partialCells[cellKey];
    }

    // Flush remaining and save
    if (pendingFlush.length > 0) {
      flushToFile();
    }
    saveProgress(progress);
  }

  // Final flush
  flushToFile("final");

  // Final count
  let finalBank: any[] = [];
  try {
    finalBank = JSON.parse(fs.readFileSync(DATA_PATH, "utf-8"));
  } catch {}

  console.log("\n\n=== Run Summary ===");
  console.log(`Questions in bank: ${finalBank.length}`);
  console.log(`Generated this run: ${thisRunGenerated} (${thisRunFailures} failures)`);
  console.log(`Total generated all runs: ${progress.totalGenerated}`);

  // Summary tables
  const byType: Record<string, number> = {};
  const byCat: Record<string, number> = {};
  const byDiff: Record<string, number> = {};
  for (const q of finalBank) {
    const t = q.type || "multiple-choice";
    const c = q.category || "unknown";
    const d = q.difficulty || "medium";
    byType[t] = (byType[t] ?? 0) + 1;
    byCat[c] = (byCat[c] ?? 0) + 1;
    byDiff[d] = (byDiff[d] ?? 0) + 1;
  }

  console.log("\n--- By Type ---");
  for (const [k, v] of Object.entries(byType).sort((a, b) => b[1] - a[1])) {
    const target = TYPE_TARGETS[k as QuestionType] ?? 0;
    const pct = target ? Math.round((v / target) * 100) : 0;
    console.log(`  ${k.padEnd(20)} ${String(v).padStart(6)} / ${String(target).padStart(6)} (${pct}%)`);
  }

  console.log("\n--- By Category ---");
  for (const [k, v] of Object.entries(byCat).sort((a, b) => b[1] - a[1])) {
    const target = CATEGORY_TARGETS[k as Category] ?? 0;
    const pct = target ? Math.round((v / target) * 100) : 0;
    console.log(`  ${k.padEnd(20)} ${String(v).padStart(6)} / ${String(target).padStart(6)} (${pct}%)`);
  }

  console.log("\n--- By Difficulty ---");
  for (const [k, v] of Object.entries(byDiff).sort()) {
    console.log(`  ${k.padEnd(20)} ${String(v).padStart(6)}`);
  }

  const remaining = cells.filter((c) => !completedSet.has(`${c.type}::${c.category}::${c.difficulty}`));
  const remainingCount = remaining.reduce((s, c) => s + c.target, 0);
  if (remainingCount > 0) {
    console.log(`\n⚠  ~${remainingCount} questions remaining. Run with --resume to continue.`);
  } else {
    console.log("\n✅ All cells completed!");
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
