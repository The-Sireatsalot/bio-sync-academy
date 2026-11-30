import { Router, type Request, type Response } from "express";
import { readFileSync } from "fs";
import path from "path";
import { db } from "@workspace/db";
import { reviewItems, miniQuizScores } from "@workspace/db/schema";
import { eq, sql, and, gte, desc } from "drizzle-orm";
import { getAuthUserId } from "../lib/auth";

const workspaceRoot = process.cwd().endsWith(path.join("artifacts", "api-server"))
  ? path.resolve(process.cwd(), "../..")
  : process.cwd();

const dataPath = path.resolve(workspaceRoot, "artifacts/api-server/data/nclex-questions.json");
let questions: any[] = [];
try {
  questions = JSON.parse(readFileSync(dataPath, "utf-8"));
} catch {
  // handled gracefully — mini-quiz returns an empty list
}

const router = Router();

// ─── Seeded daily selection ───────────────────────────────────────────────────

/** FNV-1a string hash → 32-bit unsigned int seed. */
function hashSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32 — small deterministic PRNG. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Strip the answer key from a multiple-choice question. Options remain as
 * "A. …" strings; the correct letter is withheld — grading goes through the
 * existing POST /api/nclex/grade-answer endpoint.
 */
function stripMc(q: any) {
  return {
    id: q.id,
    type: q.type ?? "multiple-choice",
    category: q.category,
    difficulty: q.difficulty,
    stem: q.stem,
    options: q.options,
    rationale: q.rationale,
  };
}

// GET /api/dashboard/mini-quiz — 5 MC questions for today, stable per user+day
router.get("/dashboard/mini-quiz", (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const date = new Date().toISOString().slice(0, 10);
  const rand = mulberry32(hashSeed(`${userId}:${date}`));

  const mcPool = questions.filter(q => (q.type ?? "multiple-choice") === "multiple-choice");

  // Deterministic Fisher–Yates shuffle on a copy, then take the first 5.
  const shuffled = [...mcPool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  res.json({ date, questions: shuffled.slice(0, 5).map(stripMc) });
});

// POST /api/dashboard/mini-quiz/score — upsert today's score (one row per user per day)
router.post("/dashboard/mini-quiz/score", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  // Always use the server's current UTC date — never trust the client's date
  const date = new Date().toISOString().slice(0, 10);

  const { score, total } = req.body as { score?: unknown; total?: unknown };

  // Validate: both must be finite integers, 0 ≤ score ≤ total, total ≥ 1
  if (
    typeof score !== "number" || !Number.isFinite(score) || !Number.isInteger(score) ||
    typeof total !== "number" || !Number.isFinite(total) || !Number.isInteger(total) ||
    total < 1 || score < 0 || score > total
  ) {
    res.status(400).json({ error: "score and total must be non-negative integers with 0 ≤ score ≤ total and total ≥ 1" }); return;
  }

  const resolvedTotal = total as number;

  await db
    .insert(miniQuizScores)
    .values({ userId, date, score, total: resolvedTotal })
    .onConflictDoUpdate({
      target: [miniQuizScores.userId, miniQuizScores.date],
      set: {
        score: sql`GREATEST(excluded.score, ${miniQuizScores.score})`,
        total: resolvedTotal,
        updatedAt: new Date(),
      },
    });

  res.json({ ok: true, date, score, total: resolvedTotal });
});

// GET /api/dashboard/mini-quiz/history — last 7 days of scores for the current user
router.get("/dashboard/mini-quiz/history", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  // Date 7 days ago (inclusive)
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - 6);
  const sinceStr = since.toISOString().slice(0, 10);

  const rows = await db
    .select({
      date: miniQuizScores.date,
      score: miniQuizScores.score,
      total: miniQuizScores.total,
    })
    .from(miniQuizScores)
    .where(and(eq(miniQuizScores.userId, userId), gte(miniQuizScores.date, sinceStr)))
    .orderBy(desc(miniQuizScores.date))
    .limit(7);

  const avg7 =
    rows.length > 0
      ? Math.round((rows.reduce((s, r) => s + (r.score / r.total) * 100, 0) / rows.length))
      : null;

  res.json({ scores: rows, avg7 });
});

// GET /api/dashboard/stats — lightweight stats for the dashboard progress bar
router.get("/dashboard/stats", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(reviewItems)
    .where(eq(reviewItems.userId, userId));

  res.json({ totalReviewed: row?.count ?? 0 });
});

export default router;
