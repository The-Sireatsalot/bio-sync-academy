import { db } from "@workspace/db";
import { userStreaks } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string): number {
  const da = new Date(a + "T00:00:00Z").getTime();
  const db_ = new Date(b + "T00:00:00Z").getTime();
  return Math.round((db_ - da) / (1000 * 60 * 60 * 24));
}

/**
 * Records study activity for the given user "today". Increments the streak
 * if the last activity was yesterday, resets it if there's a gap, and leaves
 * it unchanged if already recorded today.
 */
export async function recordActivity(userId: string): Promise<{ currentStreak: number; longestStreak: number }> {
  const today = todayStr();
  const [existing] = await db.select().from(userStreaks).where(eq(userStreaks.userId, userId));

  if (!existing) {
    await db.insert(userStreaks).values({
      userId, currentStreak: 1, longestStreak: 1, lastActiveDate: today,
    });
    return { currentStreak: 1, longestStreak: 1 };
  }

  if (existing.lastActiveDate === today) {
    return { currentStreak: existing.currentStreak, longestStreak: existing.longestStreak };
  }

  const gap = existing.lastActiveDate ? daysBetween(existing.lastActiveDate, today) : Infinity;
  const nextStreak = gap === 1 ? existing.currentStreak + 1 : 1;
  const nextLongest = Math.max(existing.longestStreak, nextStreak);

  await db.update(userStreaks)
    .set({ currentStreak: nextStreak, longestStreak: nextLongest, lastActiveDate: today, updatedAt: new Date() })
    .where(eq(userStreaks.userId, userId));

  return { currentStreak: nextStreak, longestStreak: nextLongest };
}

export async function getStreak(userId: string): Promise<{ currentStreak: number; longestStreak: number }> {
  const [existing] = await db.select().from(userStreaks).where(eq(userStreaks.userId, userId));
  if (!existing) return { currentStreak: 0, longestStreak: 0 };

  // If the streak wasn't extended today or yesterday, it's effectively broken.
  const today = todayStr();
  const gap = existing.lastActiveDate ? daysBetween(existing.lastActiveDate, today) : Infinity;
  if (gap > 1) return { currentStreak: 0, longestStreak: existing.longestStreak };
  return { currentStreak: existing.currentStreak, longestStreak: existing.longestStreak };
}
