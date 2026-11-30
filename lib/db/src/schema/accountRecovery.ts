import { jsonb, pgTable, text, timestamp, boolean } from "drizzle-orm/pg-core";

/**
 * Durable audit trail for Clerk identity recovery. The report is captured before
 * any ownership update and the completed row remains the evidence for a later
 * support/admin review.
 */
export const identityRecoveryRuns = pgTable("identity_recovery_runs", {
  id: text("id").primaryKey(),
  canonicalUserId: text("canonical_user_id").notNull(),
  verifiedEmail: text("verified_email").notNull(),
  status: text("status").notNull().default("preview"),
  dryRun: boolean("dry_run").notNull().default(true),
  report: jsonb("report").notNull(),
  actorUserId: text("actor_user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

/**
 * A legacy Clerk ID can only be linked once. Keeping this separate from the
 * report makes a second account with the same email fail closed instead of
 * silently reusing already-recovered data.
 */
export const accountIdentityLinks = pgTable("account_identity_links", {
  legacyUserId: text("legacy_user_id").primaryKey(),
  canonicalUserId: text("canonical_user_id").notNull(),
  verifiedEmail: text("verified_email").notNull(),
  linkedAt: timestamp("linked_at", { withTimezone: true }).defaultNow().notNull(),
});

export type IdentityRecoveryRun = typeof identityRecoveryRuns.$inferSelect;
export type AccountIdentityLink = typeof accountIdentityLinks.$inferSelect;