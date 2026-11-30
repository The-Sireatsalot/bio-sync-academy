import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { userPreferences } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { getAuthUserId } from "../lib/auth";

const router = Router();

router.get("/preferences", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
  res.json({ remindersEnabled: prefs?.remindersEnabled ?? false });
});

router.post("/preferences", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { remindersEnabled } = req.body as { remindersEnabled: boolean };

  const [existing] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
  if (existing) {
    await db.update(userPreferences)
      .set({ remindersEnabled: !!remindersEnabled, updatedAt: new Date() })
      .where(eq(userPreferences.userId, userId));
  } else {
    await db.insert(userPreferences).values({ userId, remindersEnabled: !!remindersEnabled });
  }

  res.json({ ok: true, remindersEnabled: !!remindersEnabled });
});

export default router;
