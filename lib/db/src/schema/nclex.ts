import { pgTable, text, integer, timestamp, jsonb } from "drizzle-orm/pg-core";

export const nclexGeneratedQuestionsTable = pgTable("nclex_generated_questions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  questionData: jsonb("question_data").$type<Record<string, unknown>>().notNull(),
  /** IDs of the uploaded files this question was generated from (null for topic-based generation). */
  sourceFileIds: text("source_file_ids").array(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const nclexFileGenerationsTable = pgTable("nclex_file_generations", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  status: text("status").notNull().default("queued"),
  progress: integer("progress").notNull().default(0),
  requestedCount: integer("requested_count").notNull().default(0),
  addedCount: integer("added_count").notNull().default(0),
  /** IDs of the questions inserted by this generation — powers "Practice these questions now". */
  addedQuestionIds: jsonb("added_question_ids").$type<string[]>(),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type NclexGeneratedQuestion = typeof nclexGeneratedQuestionsTable.$inferSelect;
export type NclexFileGeneration = typeof nclexFileGenerationsTable.$inferSelect;
