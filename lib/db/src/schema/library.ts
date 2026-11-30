import { pgTable, text, timestamp, unique, index } from "drizzle-orm/pg-core";

/** Per-user saved dashboard items (drug of the day, skill, quiz rationale, MAIA reply). */
export const savedItems = pgTable(
  "saved_items",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull(),
    /** drug | skill | quiz_explanation | maia_response */
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull().default(""),
    savedAt: timestamp("saved_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    unique("saved_items_user_kind_title_ux").on(t.userId, t.kind, t.title),
    index("saved_items_user_idx").on(t.userId),
  ]
);

export type SavedItem = typeof savedItems.$inferSelect;
export type InsertSavedItem = typeof savedItems.$inferInsert;
