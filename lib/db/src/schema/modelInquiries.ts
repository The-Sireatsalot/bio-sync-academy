import { jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const modelInquiries = pgTable("model_inquiries", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  submissionId: text("submission_id").notNull(),
  type: text("type").notNull(),
  fields: jsonb("fields").$type<Record<string, unknown>>().notNull(),
  status: text("status").notNull().default("new"),
  notificationStatus: text("notification_status").notNull().default("pending"),
  notificationSentAt: timestamp("notification_sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, table => [
  uniqueIndex("model_inquiries_submission_id_unique").on(table.submissionId),
]);

export type ModelInquiry = typeof modelInquiries.$inferSelect;
export type InsertModelInquiry = typeof modelInquiries.$inferInsert;
