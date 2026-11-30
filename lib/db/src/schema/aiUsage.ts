import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const aiRuntimeSettings = pgTable("ai_runtime_settings", {
  id: text("id").primaryKey(),
  aiEnabled: boolean("ai_enabled").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const aiProviderUsage = pgTable("ai_provider_usage", {
  id: uuid("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  requestId: uuid("request_id").notNull(),
  jobId: uuid("job_id").notNull(),
  // No FK: retain usage history if an account is later removed.
  userId: text("user_id"),
  creditAction: text("credit_action").notNull(),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  /** Legacy snapshot retained for additive migration compatibility; reports use users.is_internal. */
  isInternal: boolean("is_internal").notNull().default(false),
  status: text("status").notNull().default("completed"),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  imageCount: integer("image_count"),
  latencyMs: integer("latency_ms"),
  /** Legacy write-time value retained for compatibility; reports price usage at query time. */
  estimatedCostUsd: numeric("estimated_cost_usd", { precision: 14, scale: 10 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("ai_provider_usage_created_at_idx").on(table.createdAt),
  index("ai_provider_usage_internal_created_at_idx").on(table.isInternal, table.createdAt),
  index("ai_provider_usage_action_created_at_idx").on(table.creditAction, table.createdAt),
  index("ai_provider_usage_user_created_at_idx").on(table.userId, table.createdAt),
]);

export type AiRuntimeSettings = typeof aiRuntimeSettings.$inferSelect;
export type AiProviderUsage = typeof aiProviderUsage.$inferSelect;