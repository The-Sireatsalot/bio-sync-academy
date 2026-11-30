import { pgTable, text, integer, timestamp, unique, index } from "drizzle-orm/pg-core";

/** One score row per user per calendar day for the daily NCLEX mini-quiz. */
export const miniQuizScores = pgTable(
  "mini_quiz_scores",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull(),
    /** ISO date string YYYY-MM-DD (UTC) */
    date: text("date").notNull(),
    score: integer("score").notNull(),
    total: integer("total").notNull().default(5),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    unique("mini_quiz_scores_user_date_ux").on(t.userId, t.date),
    index("mini_quiz_scores_user_date_idx").on(t.userId, t.date),
  ]
);

export type MiniQuizScore = typeof miniQuizScores.$inferSelect;
export type InsertMiniQuizScore = typeof miniQuizScores.$inferInsert;
