import { Router, type Request, type Response } from "express";
import type OpenAI from "openai";
import { db } from "@workspace/db";
import { drugFacts, reviewItems, type InsertDrugFact } from "@workspace/db/schema";
import { eq, and, asc, inArray } from "drizzle-orm";
import { getAuthUserId } from "../lib/auth";
import { logger } from "../lib/logger";
import { OPENAI_TEXT_MODEL, getTextClient, parseStructuredJson } from "../lib/aiProvider";

const router = Router();

// ─── Constants ────────────────────────────────────────────────────────────────

const PER_CALL_TIMEOUT_MS = 45_000;
const MIN_AI_CARDS = 3;

// NCLEX Top 50 drugs for Smart Session seeding when no SRS history exists
const NCLEX_TOP_50_DRUGS = [
  "metformin", "lisinopril", "metoprolol", "furosemide", "warfarin",
  "digoxin", "morphine", "vancomycin", "heparin", "levothyroxine",
  "amlodipine", "atorvastatin", "omeprazole", "prednisone", "albuterol",
  "acetaminophen", "ibuprofen", "aspirin", "amoxicillin", "ciprofloxacin",
  "ondansetron", "lorazepam", "sertraline", "atenolol", "clopidogrel",
  "hydrochlorothiazide", "potassium chloride", "insulin glargine", "naloxone",
  "epinephrine", "dopamine", "dobutamine", "nitroglycerine", "amiodarone",
  "phenytoin", "levetiracetam", "carbamazepine", "lithium", "haloperidol",
  "olanzapine", "risperidone", "metronidazole", "azithromycin", "ceftriaxone",
  "piperacillin-tazobactam", "enoxaparin", "alteplase", "adenosine", "atropine",
];

// ─── AI Prompt ────────────────────────────────────────────────────────────────

const DRUG_FACTS_PROMPT = `You are MAIA, an expert nursing and pharmacology tutor for Bio-Sync Academy. You will receive structured FDA drug label data for a specific drug. Generate a set of NCLEX-style study cards covering the key facts nursing students must know.

For each card, specify a factType. Available factTypes:
- "mechanism" — how the drug works pharmacologically
- "side_effects" — adverse effects, including life-threatening ones
- "nursing" — nursing considerations, monitoring parameters, patient education
- "safety" — high-alert warnings, contraindications, black box warnings, overdose management
- "recognition" — generic name, brand names, drug class/suffix patterns

Generate cards covering all applicable factTypes (usually 8–15 cards total, at least 1 per factType that has enough data). Each card must have 4 multiple-choice quiz options.

Respond ONLY with valid JSON matching this schema:
{
  "cards": [
    {
      "factType": "mechanism" | "side_effects" | "nursing" | "safety" | "recognition",
      "front": "string (concise clinical question or prompt)",
      "back": "string (clinically precise answer, 1-3 sentences)",
      "quizOptions": [
        { "key": "A", "text": "string" },
        { "key": "B", "text": "string" },
        { "key": "C", "text": "string" },
        { "key": "D", "text": "string" }
      ],
      "quizCorrect": "A" | "B" | "C" | "D"
    }
  ]
}

Rules:
- All 4 quiz options must be plausible at first glance; only one is clearly correct
- Keep fronts concise (under 120 characters when possible)
- Back text should be clinically precise and teach the reasoning, not just state the answer
- Do not repeat the same fact across multiple cards
- If the drug has a black box warning, always include a safety card about it`;

const AI_ONLY_PROMPT = `You are MAIA, an expert nursing and pharmacology tutor for Bio-Sync Academy. Generate NCLEX-style study cards for the drug: {{DRUG_NAME}}.

This drug may not be in major FDA databases, so generate based on established pharmacology knowledge. Each card should cover what nursing students need to know for NCLEX and clinical practice.

Generate cards covering: mechanism of action, key side effects, nursing considerations, safety/high-alert info, and recognition (class/suffix/brands).

Respond ONLY with valid JSON matching this schema:
{
  "cards": [
    {
      "factType": "mechanism" | "side_effects" | "nursing" | "safety" | "recognition",
      "front": "string",
      "back": "string",
      "quizOptions": [
        { "key": "A", "text": "string" },
        { "key": "B", "text": "string" },
        { "key": "C", "text": "string" },
        { "key": "D", "text": "string" }
      ],
      "quizCorrect": "A" | "B" | "C" | "D"
    }
  ]
}

Rules: generate 8–12 cards covering all factTypes, clinically precise, NCLEX-focused.`;

// ─── Types ────────────────────────────────────────────────────────────────────

interface FdaDrugData {
  genericName: string;
  drugClass: string;
  brandNames?: string[];
  mechanismOfAction?: string;
  indicationsAndUsage?: string;
  warnings?: string;
  adverseReactions?: string;
  contraindications?: string;
  boxedWarning?: string;
  dosageAndAdministration?: string;
  drugInteractions?: string;
}

interface RawCard {
  factType?: string;
  front?: string;
  back?: string;
  quizOptions?: Array<{ key: string; text: string }>;
  quizCorrect?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const VALID_FACT_TYPES = new Set(["mechanism", "side_effects", "nursing", "safety", "recognition"]);

function isValidCard(c: RawCard): c is Required<RawCard> {
  return (
    typeof c?.factType === "string" &&
    VALID_FACT_TYPES.has(c.factType) &&
    typeof c?.front === "string" && c.front.length > 3 &&
    typeof c?.back === "string" && c.back.length > 3
  );
}

function countPopulatedFdaFields(drug: FdaDrugData): number {
  return [
    drug.mechanismOfAction,
    drug.indicationsAndUsage,
    drug.warnings,
    drug.adverseReactions,
    drug.contraindications,
    drug.boxedWarning,
    drug.dosageAndAdministration,
  ].filter(f => f && f.trim().length > 20).length;
}

/** Build minimal flip-only cards from raw FDA fields (fallback when AI fails) */
function buildFallbackCards(drug: FdaDrugData): Array<InsertDrugFact & { drugId: string }> {
  const cards: Array<Omit<InsertDrugFact, "id" | "createdAt"> & { drugId: string }> = [];
  const id = drug.genericName.toLowerCase().replace(/\s+/g, "-");

  if (drug.mechanismOfAction) {
    cards.push({
      drugId: id,
      drugName: drug.genericName,
      drugClass: drug.drugClass,
      factType: "mechanism",
      front: `What is the mechanism of action of ${drug.genericName}?`,
      back: drug.mechanismOfAction.slice(0, 500),
      source: "fda_ai",
    });
  }

  if (drug.warnings || drug.boxedWarning) {
    cards.push({
      drugId: id,
      drugName: drug.genericName,
      drugClass: drug.drugClass,
      factType: "safety",
      front: `What are the key safety warnings for ${drug.genericName}?`,
      back: (drug.boxedWarning || drug.warnings || "").slice(0, 500),
      source: "fda_ai",
    });
  }

  if (drug.adverseReactions) {
    cards.push({
      drugId: id,
      drugName: drug.genericName,
      drugClass: drug.drugClass,
      factType: "side_effects",
      front: `What are the primary adverse reactions of ${drug.genericName}?`,
      back: drug.adverseReactions.slice(0, 500),
      source: "fda_ai",
    });
  }

  if (drug.indicationsAndUsage) {
    cards.push({
      drugId: id,
      drugName: drug.genericName,
      drugClass: drug.drugClass,
      factType: "nursing",
      front: `What are the primary indications for ${drug.genericName}?`,
      back: drug.indicationsAndUsage.slice(0, 500),
      source: "fda_ai",
    });
  }

  if (drug.brandNames?.length) {
    cards.push({
      drugId: id,
      drugName: drug.genericName,
      drugClass: drug.drugClass,
      factType: "recognition",
      front: `What are the brand names for ${drug.genericName}?`,
      back: `Brand names include: ${drug.brandNames.join(", ")}. Drug class: ${drug.drugClass}.`,
      source: "fda_ai",
    });
  }

  // Ensure at least 2 cards
  if (cards.length === 0) {
    cards.push({
      drugId: id,
      drugName: drug.genericName,
      drugClass: drug.drugClass,
      factType: "nursing",
      front: `What drug class does ${drug.genericName} belong to?`,
      back: `${drug.genericName} belongs to the ${drug.drugClass} class.`,
      source: "fda_ai",
    });
  }

  return cards as Array<InsertDrugFact & { drugId: string }>;
}

async function generateCardsWithAi(
  drug: FdaDrugData,
): Promise<RawCard[]> {
  const aiClient = await getTextClient();
  if (!aiClient) return [];

  const fieldText = [
    drug.mechanismOfAction && `Mechanism of action: ${drug.mechanismOfAction}`,
    drug.indicationsAndUsage && `Indications: ${drug.indicationsAndUsage}`,
    drug.warnings && `Warnings: ${drug.warnings}`,
    drug.boxedWarning && `BLACK BOX WARNING: ${drug.boxedWarning}`,
    drug.adverseReactions && `Adverse reactions: ${drug.adverseReactions}`,
    drug.contraindications && `Contraindications: ${drug.contraindications}`,
    drug.dosageAndAdministration && `Dosage: ${drug.dosageAndAdministration}`,
    drug.drugInteractions && `Drug interactions: ${drug.drugInteractions}`,
    drug.brandNames?.length && `Brand names: ${drug.brandNames.join(", ")}`,
  ].filter(Boolean).join("\n\n").slice(0, 10_000);

  try {
    const completion = await aiClient.chat.completions.create(
      {
        model: OPENAI_TEXT_MODEL,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: DRUG_FACTS_PROMPT },
          {
            role: "user",
            content: `Drug: ${drug.genericName} (${drug.drugClass})\n\nFDA Data:\n${fieldText}`,
          },
        ],
      },
      { timeout: PER_CALL_TIMEOUT_MS, maxRetries: 1 },
    );
    const raw = parseStructuredJson<{ cards?: RawCard[] }>(completion.choices[0].message.content);
    return raw.cards ?? [];
  } catch (err: any) {
    logger.warn({ err: err?.message, drug: drug.genericName }, "drug-facts: AI call failed");
    return [];
  }
}

async function generateAiOnlyCards(drugName: string): Promise<RawCard[]> {
  const aiClient = await getTextClient();
  if (!aiClient) return [];

  try {
    const completion = await aiClient.chat.completions.create(
      {
        model: OPENAI_TEXT_MODEL,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: AI_ONLY_PROMPT.replace("{{DRUG_NAME}}", drugName),
          },
          { role: "user", content: `Generate study cards for: ${drugName}` },
        ],
      },
      { timeout: PER_CALL_TIMEOUT_MS, maxRetries: 1 },
    );
    const raw = parseStructuredJson<{ cards?: RawCard[] }>(completion.choices[0].message.content);
    return raw.cards ?? [];
  } catch (err: any) {
    logger.warn({ err: err?.message, drugName }, "drug-facts: AI-only generation failed");
    return [];
  }
}

async function fetchFdaDrugByName(drugName: string): Promise<FdaDrugData | null> {
  try {
    const url = `https://api.fda.gov/drug/label.json?search=openfda.generic_name:"${encodeURIComponent(drugName)}"&limit=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok || res.status === 404) return null;
    const data = await res.json() as { results?: any[] };
    if (!data.results?.length) return null;
    const r = data.results[0];
    const o = r.openfda || {};
    const first = (arr: string[] | undefined) => (arr && arr[0]) ? arr[0].trim() : "";
    return {
      genericName: (o.generic_name?.[0] || drugName).toLowerCase().replace(/\s+tablet.*|capsule.*|injection.*/i, "").trim(),
      drugClass: ((o.pharm_class_epc?.[0] || o.pharm_class_cs?.[0] || "Drug")
        .replace(/\s*\[EPC\]|\s*\[CS\]|\s*\[MoA\]|\s*\[PE\]/g, "").trim()),
      brandNames: Array.from(new Set<string>((o.brand_name as string[] | undefined ?? []).map(b => b.trim()))).slice(0, 4),
      mechanismOfAction: first(r.mechanism_of_action),
      indicationsAndUsage: first(r.indications_and_usage),
      warnings: first(r.warnings),
      adverseReactions: first(r.adverse_reactions),
      contraindications: first(r.contraindications),
      boxedWarning: first(r.boxed_warning),
      dosageAndAdministration: first(r.dosage_and_administration),
      drugInteractions: first(r.drug_interactions),
    };
  } catch {
    return null;
  }
}

function serializeCard(c: typeof drugFacts.$inferSelect) {
  return {
    id: c.id,
    drugId: c.drugId,
    drugName: c.drugName,
    drugClass: c.drugClass,
    factType: c.factType,
    front: c.front,
    back: c.back,
    quizOptions: c.quizOptions,
    quizCorrect: c.quizCorrect,
    source: c.source,
  };
}

// ─── Routes ───────────────────────────────────────────────────────────────────
// IMPORTANT: static routes must be registered before parameterized (:drugId) routes
// to prevent Express from swallowing e.g. "/drug-facts/smart-session" as a drugId lookup.

/**
 * GET /api/drug-facts/smart-session
 * Returns up to 20 ranked cards based on SRS history, or seeds from NCLEX Top 50.
 * refIds are stored as "df_<drugFact.id>" (stable UUID-based identity).
 * Registered BEFORE /:drugId so Express matches it as a static path.
 */
router.get("/drug-facts/smart-session", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  // Query student's drug_fact review items
  const srsItems = await db
    .select()
    .from(reviewItems)
    .where(and(eq(reviewItems.userId, userId), eq(reviewItems.kind, "drug_fact")));

  if (srsItems.length >= 5) {
    // Rank: low ease factor = weaker memory; overdue = urgent
    const now = new Date();
    const scored = srsItems.map(item => {
      const overdueDays = Math.max(0, (now.getTime() - item.dueDate.getTime()) / 86_400_000);
      return { item, score: (300 - item.easeFactor) + overdueDays * 10 };
    });
    scored.sort((a, b) => b.score - a.score);

    // Extract drug_fact UUIDs from stable refIds: "df_<uuid>"
    const factIds = scored
      .slice(0, 20)
      .map(s => {
        const refId = s.item.refId;
        return refId.startsWith("df_") ? refId.slice(3) : null;
      })
      .filter((id): id is string => id !== null && id.length > 0);

    if (factIds.length > 0) {
      // Fetch all ranked cards in one query
      const cards = await db.select().from(drugFacts).where(inArray(drugFacts.id, factIds));

      if (cards.length > 0) {
        // Re-order cards to match the SRS ranking
        const cardById = new Map(cards.map(c => [c.id, c]));
        const ordered = factIds
          .map(id => cardById.get(id))
          .filter((c): c is typeof cards[0] => c !== undefined);

        res.json({ cards: ordered.map(serializeCard), source: "srs" });
        return;
      }
    }
    // SRS items exist but refIds don't match DB records (legacy data or cleared cache)
    // Fall through to NCLEX Top 50 seed
  }

  // No SRS history (or no matching records) — seed from cached cards or Top 50 list
  const existingCards = await db.select().from(drugFacts);

  res.json({
    cards: existingCards.slice(0, 20).map(serializeCard),
    source: "nclex_top50",
    seedDrugs: NCLEX_TOP_50_DRUGS.slice(0, 10),
  });
});

/**
 * POST /api/drug-facts/generate-ai-only
 * For drugs not in FDA — generate from AI directly. Requires auth.
 * POST routes don't conflict with GET /:drugId but kept here near its sibling.
 */
router.post("/drug-facts/generate-ai-only", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Login required to generate drug study cards." });
    return;
  }

  const { drugName } = req.body as { drugName?: string };
  if (!drugName?.trim()) {
    res.status(400).json({ error: "drugName is required" });
    return;
  }

  const normalizedId = `ai_${drugName.trim().toLowerCase().replace(/\s+/g, "-")}`;

  // Cache hit — no AI cost
  const cached = await db.select().from(drugFacts).where(eq(drugFacts.drugId, normalizedId));
  if (cached.length > 0) {
    res.json({ cards: cached.map(serializeCard), aiOnly: true, cached: true, disclaimer: true });
    return;
  }

  const rawCards = await generateAiOnlyCards(drugName.trim());
  const validCards = rawCards.filter(isValidCard);

  if (validCards.length < 2) {
    const minimal: InsertDrugFact[] = [
      {
        drugId: normalizedId,
        drugName: drugName.trim(),
        drugClass: "Unknown",
        factType: "nursing",
        front: `What should nurses know about ${drugName}?`,
        back: `${drugName} — verify current indications, contraindications, and monitoring parameters with clinical references.`,
        source: "ai_only",
      },
    ];
    await db.insert(drugFacts).values(minimal).onConflictDoNothing();
    const inserted = await db.select().from(drugFacts).where(eq(drugFacts.drugId, normalizedId));
    res.json({ cards: inserted.map(serializeCard), aiOnly: true, cached: false, disclaimer: true });
    return;
  }

  const rows: InsertDrugFact[] = validCards.map(c => ({
    drugId: normalizedId,
    drugName: drugName.trim(),
    drugClass: "AI-Generated",
    factType: c.factType,
    front: c.front,
    back: c.back,
    quizOptions: Array.isArray(c.quizOptions) && c.quizOptions.length === 4 ? c.quizOptions : undefined,
    quizCorrect: c.quizCorrect ?? undefined,
    source: "ai_only" as const,
  }));

  await db.insert(drugFacts).values(rows).onConflictDoNothing();
  const inserted = await db.select().from(drugFacts).where(eq(drugFacts.drugId, normalizedId));
  res.json({ cards: inserted.map(serializeCard), aiOnly: true, cached: false, disclaimer: true });
});

/**
 * GET /api/drug-facts/:drugId
 * Cache hits are public. AI generation requires auth.
 * Registered AFTER static routes (smart-session) to avoid shadowing them.
 */
router.get("/drug-facts/:drugId", async (req: Request, res: Response) => {
  // Normalize to string — Express params can be string | string[] in some TS configs
  const drugId: string = String(req.params.drugId);

  // Cache hits — available to all users (no AI cost)
  const cached = await db.select().from(drugFacts).where(eq(drugFacts.drugId, drugId));
  if (cached.length > 0) {
    const thinData = cached.every(c => !c.quizOptions);
    res.json({ cards: cached.map(serializeCard), thinData, cached: true });
    return;
  }

  // AI generation requires auth
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Login required to generate drug study cards." });
    return;
  }

  // Fetch from FDA
  let fdaDrug: FdaDrugData | null = null;
  try {
    const url = `https://api.fda.gov/drug/label.json?search=set_id:"${encodeURIComponent(drugId)}"&limit=1`;
    const fdaRes = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (fdaRes.ok && fdaRes.status !== 404) {
      const data = await fdaRes.json() as { results?: any[] };
      if (data.results?.length) {
        const r = data.results[0];
        const o = r.openfda || {};
        const first = (arr: string[] | undefined) => (arr && arr[0]) ? arr[0].trim() : "";
        fdaDrug = {
          genericName: (o.generic_name?.[0] || drugId).toLowerCase().replace(/\s+tablet.*|capsule.*|injection.*/i, "").trim(),
          drugClass: ((o.pharm_class_epc?.[0] || o.pharm_class_cs?.[0] || "Drug")
            .replace(/\s*\[EPC\]|\s*\[CS\]|\s*\[MoA\]|\s*\[PE\]/g, "").trim()),
          brandNames: Array.from(new Set<string>((o.brand_name as string[] | undefined ?? []).map(b => b.trim()))).slice(0, 4),
          mechanismOfAction: first(r.mechanism_of_action),
          indicationsAndUsage: first(r.indications_and_usage),
          warnings: first(r.warnings),
          adverseReactions: first(r.adverse_reactions),
          contraindications: first(r.contraindications),
          boxedWarning: first(r.boxed_warning),
          dosageAndAdministration: first(r.dosage_and_administration),
          drugInteractions: first(r.drug_interactions),
        };
      }
    }
  } catch (err: any) {
    logger.warn({ err: err?.message, drugId }, "drug-facts: FDA fetch failed");
  }

  if (!fdaDrug) {
    res.status(404).json({ error: "Drug not found in FDA. Use generate-ai-only for unlisted drugs.", thinData: false });
    return;
  }

  const thinData = countPopulatedFdaFields(fdaDrug) < 3;

  // Try AI generation
  const rawCards = await generateCardsWithAi(fdaDrug);
  const validCards = rawCards.filter(isValidCard);
  let rows: InsertDrugFact[];

  if (validCards.length >= MIN_AI_CARDS) {
    rows = validCards.map(c => ({
      drugId,
      drugName: fdaDrug!.genericName,
      drugClass: fdaDrug!.drugClass,
      factType: c.factType,
      front: c.front,
      back: c.back,
      quizOptions: Array.isArray(c.quizOptions) && c.quizOptions.length === 4 ? c.quizOptions : undefined,
      quizCorrect: c.quizCorrect ?? undefined,
      source: "fda_ai" as const,
    }));
  } else {
    logger.warn({ drugId, validCards: validCards.length }, "drug-facts: falling back to minimal FDA cards");
    rows = buildFallbackCards(fdaDrug).map(c => ({ ...c, drugId }));
  }

  if (rows.length > 0) {
    try {
      await db.insert(drugFacts).values(rows).onConflictDoNothing();
    } catch (err: any) {
      logger.warn({ err: err?.message }, "drug-facts: insert conflict (race), reading from cache");
    }
  }

  const inserted = await db.select().from(drugFacts).where(eq(drugFacts.drugId, drugId));
  res.json({ cards: inserted.map(serializeCard), thinData, cached: false });
});

export default router;
