import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  tierExpiresAt: timestamp("tier_expires_at"),
  /**
   * Verified accounts can publish their submitted AI-generated pathways to the
   * community immediately. All other accounts require an admin review first.
   */
  verified: boolean("verified").notNull().default(false),
  /** Internal/test accounts are excluded from admin usage reports by user ID. */
  isInternal: boolean("is_internal").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
  /**
   * Set to the current timestamp when syncClerkPlan exhausts all retries.
   * Cleared back to NULL on the next successful Clerk metadata update for this user.
   * Queried by GET /admin/clerk-sync-failures to surface stuck accounts.
   */
  clerkSyncFailedAt: timestamp("clerk_sync_failed_at"),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
