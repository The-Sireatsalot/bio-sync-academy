import { db } from "@workspace/db";
import { userPreferences, reviewItems, userStreaks } from "@workspace/db/schema";
import { eq, and, lte, sql } from "drizzle-orm";
import { sendEmail } from "./email";
import { logger } from "./logger";

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * A streak is "at risk" if the user has an active streak (>0) but hasn't
 * studied yet today — i.e. lastActiveDate is before today. If they don't do
 * anything today the streak will reset to 0 the next time it's read.
 */
function isStreakAtRisk(streak: { currentStreak: number; lastActiveDate: string | null }): boolean {
  return streak.currentStreak > 0 && streak.lastActiveDate !== todayStr();
}

function looksLikeEmail(value: string): boolean {
  return /.+@.+\..+/.test(value);
}

async function resolveEmail(userId: string): Promise<string | null> {
  if (looksLikeEmail(userId)) return userId;
  try {
    const { clerkClient } = await import("@clerk/express");
    const client = clerkClient;
    const user = await client.users.getUser(userId);
    return user.emailAddresses[0]?.emailAddress ?? null;
  } catch {
    return null;
  }
}

/**
 * Sends reminders to every opted-in user who either (a) has at least one
 * review item due, or (b) has an active streak that's at risk of breaking
 * because they haven't studied yet today. Safe to call on an interval (e.g.
 * once/day) — users with nothing due and no streak at risk are skipped.
 *
 * Reminders are not tier-gated: per the product's tier limits table, tier
 * only restricts MAIA usage, pathway generation, document slots, and
 * publishing — not reminders/streaks, which are available to every tier.
 *
 * Delivery itself goes through sendEmail(), which is an intentional
 * log-only no-op for now (real provider explicitly deferred) — this
 * function still computes the full "who and why" reminder list so that
 * wiring a provider later is a one-line change in email.ts, not a rewrite
 * of the selection logic.
 */
export async function sendDueReminders(): Promise<{ sent: number; skipped: number }> {
  const optedIn = await db.select().from(userPreferences).where(eq(userPreferences.remindersEnabled, true));

  let sent = 0;
  let skipped = 0;

  for (const pref of optedIn) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reviewItems)
      .where(and(eq(reviewItems.userId, pref.userId), lte(reviewItems.dueDate, new Date())));

    const [streak] = await db.select().from(userStreaks).where(eq(userStreaks.userId, pref.userId));
    const streakAtRisk = streak ? isStreakAtRisk(streak) : false;

    if ((!count || count === 0) && !streakAtRisk) {
      skipped++;
      continue;
    }

    const email = await resolveEmail(pref.userId);
    if (!email) {
      skipped++;
      continue;
    }

    const parts: string[] = [];
    if (count > 0) parts.push(`${count} review${count === 1 ? "" : "s"} due`);
    if (streakAtRisk) parts.push(`your ${streak!.currentStreak}-day streak is at risk`);

    await sendEmail({
      to: email,
      subject: streakAtRisk
        ? `Don't lose your ${streak!.currentStreak}-day streak on Bio-Sync Academy`
        : `${count} review${count === 1 ? "" : "s"} due on Bio-Sync Academy`,
      text: `You have ${parts.join(" and ")}. Log in to Bio-Sync Academy to keep going!`,
    });
    sent++;
  }

  logger.info({ sent, skipped }, "Due-review reminder sweep complete");
  return { sent, skipped };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Starts a recurring background job that sends reminder emails once per day. */
export function startReminderScheduler(): void {
  setInterval(() => {
    sendDueReminders().catch((err) => logger.error({ err }, "Reminder sweep failed"));
  }, DAY_MS);
}
