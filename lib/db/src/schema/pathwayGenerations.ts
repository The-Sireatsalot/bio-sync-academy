import { pgTable, text, integer, boolean, jsonb, timestamp } from "drizzle-orm/pg-core";

/**
 * Durable record of an async pathway-generation job. Persisted (instead of
 * held only in an in-process map) so a status/result poll survives a server
 * restart, and so an orphaned job (queued/running when the process died) can
 * be detected and refunded on the next startup.
 */
export const pathwayGenerationsTable = pgTable("pathway_generations", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  status: text("status").notNull().default("queued"),
  progress: integer("progress").notNull().default(0),
  title: text("title").notNull(),
  subject: text("subject"),
  fileIds: jsonb("file_ids").$type<string[]>(),
  fileNames: jsonb("file_names").$type<string[]>(),
  targetPathwayId: text("target_pathway_id"),
  /** The pathway this job produced (or appended to), once building starts producing a result. */
  pathwayId: text("pathway_id"),
  generateExtraPractice: boolean("generate_extra_practice").notNull().default(false),
  /** pathway_gen credits charged at request time — the amount to refund if the job never completes. */
  creditsCharged: integer("credits_charged").notNull().default(0),
  refunded: boolean("refunded").notNull().default(false),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PathwayGenerationRow = typeof pathwayGenerationsTable.$inferSelect;
export type NewPathwayGenerationRow = typeof pathwayGenerationsTable.$inferInsert;
