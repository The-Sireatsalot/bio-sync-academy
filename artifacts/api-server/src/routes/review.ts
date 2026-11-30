import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { reviewItems } from "@workspace/db/schema";
import { eq, and, lte, asc } from "drizzle-orm";
import { applySm2, DEFAULT_SRS_STATE, type ReviewGrade } from "../lib/srs";
import { recordActivity, getStreak } from "../lib/streak";
import { userPreferences } from "@workspace/db/schema";
import { getAuthUserId } from "../lib/auth";

const router = Router();

// GET /api/review/due — items due for review right now
router.get("/review/due", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const items = await db.select().from(reviewItems)
    .where(and(eq(reviewItems.userId, userId), lte(reviewItems.dueDate, new Date())))
    .orderBy(asc(reviewItems.dueDate));

  res.json({ items });
});

// GET /api/review/summary — due count + streak + reminder preference (for banners)
router.get("/review/summary", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const due = await db.select({ id: reviewItems.id }).from(reviewItems)
    .where(and(eq(reviewItems.userId, userId), lte(reviewItems.dueDate, new Date())));
  const streak = await getStreak(userId);
  const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));

  res.json({
    dueCount: due.length,
    currentStreak: streak.currentStreak,
    longestStreak: streak.longestStreak,
    remindersEnabled: prefs?.remindersEnabled ?? false,
  });
});

// POST /api/review/grade — grade a review item (creates it on first review)
router.post("/review/grade", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { kind, refId, grade, front, back, question, options, correct, explanation, sourceLabel } = req.body as {
    kind: "flashcard" | "question" | "fill_blank" | "true_false";
    refId: string;
    grade: ReviewGrade;
    front?: string; back?: string;
    question?: string; options?: string[]; correct?: number;
    explanation?: string; sourceLabel?: string;
  };

  if (!kind || !refId || !grade) {
    res.status(400).json({ error: "kind, refId, and grade are required" });
    return;
  }

  const [existing] = await db.select().from(reviewItems)
    .where(and(eq(reviewItems.userId, userId), eq(reviewItems.kind, kind), eq(reviewItems.refId, refId)));

  const baseState = existing
    ? { interval: existing.interval, easeFactor: existing.easeFactor, repetitions: existing.repetitions }
    : DEFAULT_SRS_STATE;

  const result = applySm2(baseState, grade);

  if (existing) {
    await db.update(reviewItems).set({
      interval: result.interval,
      easeFactor: result.easeFactor,
      repetitions: result.repetitions,
      dueDate: result.dueDate,
      lastReviewedAt: new Date(),
    }).where(eq(reviewItems.id, existing.id));
  } else {
    await db.insert(reviewItems).values({
      userId, kind, refId,
      front: front ?? null, back: back ?? null,
      question: question ?? null, options: options ?? null,
      correct: typeof correct === "number" ? correct : null,
      explanation: explanation ?? null,
      sourceLabel: sourceLabel ?? null,
      interval: result.interval,
      easeFactor: result.easeFactor,
      repetitions: result.repetitions,
      dueDate: result.dueDate,
      lastReviewedAt: new Date(),
    });
  }

  await recordActivity(userId);

  res.json({ ok: true, nextDueDate: result.dueDate.toISOString(), interval: result.interval });
});

export default router;
