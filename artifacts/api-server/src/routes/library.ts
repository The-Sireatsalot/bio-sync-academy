import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { savedItems } from "@workspace/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { getAuthUserId } from "../lib/auth";

const router = Router();

const VALID_KINDS = ["drug", "skill", "quiz_explanation", "maia_response"] as const;
type SavedKind = (typeof VALID_KINDS)[number];

// GET /api/library — all saved items for the authenticated user (newest first)
router.get("/library", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const items = await db.select().from(savedItems)
    .where(eq(savedItems.userId, userId))
    .orderBy(desc(savedItems.savedAt));

  res.json({ items });
});

// POST /api/library/save — upsert by (userId, kind, title)
router.post("/library/save", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { kind, title, content } = req.body as { kind?: string; title?: string; content?: string };

  if (!kind || !VALID_KINDS.includes(kind as SavedKind)) {
    res.status(400).json({ error: `kind must be one of: ${VALID_KINDS.join(", ")}` });
    return;
  }
  if (!title || typeof title !== "string" || !title.trim()) {
    res.status(400).json({ error: "title is required" });
    return;
  }

  const [item] = await db.insert(savedItems)
    .values({
      userId,
      kind,
      title: title.trim().slice(0, 500),
      content: typeof content === "string" ? content : "",
    })
    .onConflictDoUpdate({
      target: [savedItems.userId, savedItems.kind, savedItems.title],
      set: { content: typeof content === "string" ? content : "", savedAt: new Date() },
    })
    .returning();

  res.json({ item });
});

// DELETE /api/library/:id — remove a saved item (must belong to the user)
router.delete("/library/:id", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const itemId = String(req.params.id);
  const deleted = await db.delete(savedItems)
    .where(and(eq(savedItems.id, itemId), eq(savedItems.userId, userId)))
    .returning({ id: savedItems.id });

  if (deleted.length === 0) {
    res.status(404).json({ error: "Saved item not found" });
    return;
  }
  res.json({ ok: true });
});

export default router;
