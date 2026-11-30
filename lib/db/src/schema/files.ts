import { pgTable, text, integer, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const files = pgTable("files", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  size: integer("size").notNull(),
  mimeType: text("mime_type").notNull(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  diskPath: text("disk_path").notNull(),
  textContent: text("text_content").notNull().default(""),
  charCount: integer("char_count").notNull().default(0),
  status: text("status").notNull().default("ready"),
  ingestionStatus: text("ingestion_status").notNull().default("processing"),
  ingestionProgress: integer("ingestion_progress").notNull().default(0),
  ingestionError: text("ingestion_error"),
  ingestionAttempt: integer("ingestion_attempt").notNull().default(0),
  ingestedAt: timestamp("ingested_at", { withTimezone: true }),
  sourceHash: text("source_hash"),
});

/** Tracks direct uploads before they are finalized into a library file. */
export const fileUploadSessions = pgTable("file_upload_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  objectPath: text("object_path").notNull().unique(),
  name: text("name").notNull(),
  size: integer("size").notNull(),
  mimeType: text("mime_type").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  finalizedAt: timestamp("finalized_at", { withTimezone: true }),
}, (table) => ({
  userStatusIndex: index("file_upload_sessions_user_status_idx").on(table.userId, table.status),
}));

export const fileSourceUnits = pgTable("file_source_units", {
  id: text("id").primaryKey(),
  fileId: text("file_id").notNull(),
  userId: text("user_id").notNull(),
  ordinal: integer("ordinal").notNull(),
  kind: text("kind").notNull(),
  title: text("title"),
  pageNumber: integer("page_number"),
  section: text("section"),
  content: text("content").notNull(),
  charCount: integer("char_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  fileOrdinalUnique: uniqueIndex("file_source_units_file_ordinal_unique").on(table.fileId, table.ordinal),
  userFileIndex: index("file_source_units_user_file_idx").on(table.userId, table.fileId),
}));

export const fileSourceChunks = pgTable("file_source_chunks", {
  id: text("id").primaryKey(),
  fileId: text("file_id").notNull(),
  userId: text("user_id").notNull(),
  sourceUnitId: text("source_unit_id").notNull(),
  ordinal: integer("ordinal").notNull(),
  content: text("content").notNull(),
  contentHash: text("content_hash").notNull(),
  pageStart: integer("page_start"),
  pageEnd: integer("page_end"),
  section: text("section"),
  sourceName: text("source_name").notNull(),
  ingestionStatus: text("ingestion_status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  fileOrdinalUnique: uniqueIndex("file_source_chunks_file_ordinal_unique").on(table.fileId, table.ordinal),
  userStatusIndex: index("file_source_chunks_user_status_idx").on(table.userId, table.ingestionStatus),
  contentHashIndex: index("file_source_chunks_content_hash_idx").on(table.contentHash),
}));

export const insertFileSchema = createInsertSchema(files);
export type InsertFile = z.infer<typeof insertFileSchema>;
export type StoredFileRow = typeof files.$inferSelect;
export type FileSourceUnit = typeof fileSourceUnits.$inferSelect;
export type FileSourceChunk = typeof fileSourceChunks.$inferSelect;
