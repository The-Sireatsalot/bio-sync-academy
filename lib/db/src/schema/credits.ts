import { pgTable, text, integer, timestamp, jsonb, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const userCredits = pgTable("user_credits", {
  userId: text("user_id").primaryKey(),
  freeBalance: integer("free_balance").notNull().default(45),
  paidBalance: integer("paid_balance").notNull().default(0),
  graceCreditsUsed: integer("grace_credits_used").notNull().default(0),
  freeCreditsResetAt: timestamp("free_credits_reset_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UserCredits = typeof userCredits.$inferSelect;
export type InsertUserCredits = typeof userCredits.$inferInsert;

export const creditTransactions = pgTable("credit_transactions", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id").notNull(),
  amount: integer("amount").notNull(),
  type: text("type").notNull(),
  action: text("action"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  // Partial unique index: ensures at most one 'initial_free' row per user.
  // This is the uniqueness guarantee that initFreeCreditsForNewUser's
  // ON CONFLICT (user_id) WHERE type = 'initial_free' DO NOTHING relies on.
  uniqueIndex("credit_transactions_initial_free_unique")
    .on(table.userId)
    .where(sql`type = 'initial_free'`),
  // Partial unique index: ensures at most one 'welcome_bonus' row per user.
  // grantInvoiceCreditsAtomically uses ON CONFLICT DO NOTHING against this
  // index so concurrent grants for different invoices from the same new user
  // are still safe — only one welcome-bonus INSERT commits.
  uniqueIndex("credit_transactions_welcome_bonus_unique")
    .on(table.userId)
    .where(sql`type = 'welcome_bonus'`),
]);

export type CreditTransaction = typeof creditTransactions.$inferSelect;
export type InsertCreditTransaction = typeof creditTransactions.$inferInsert;

export const stripeEvents = pgTable("stripe_events", {
  eventId: text("event_id").primaryKey(),
  processedAt: timestamp("processed_at").defaultNow(),
});

export type StripeEvent = typeof stripeEvents.$inferSelect;

// Feature entitlements — one row per (user, feature_key), enforced unique at the
// database level so the atomic INSERT ... ON CONFLICT pattern in the consume
// endpoint guarantees at-most-once charging even under concurrent requests.
export const featureEntitlements = pgTable("feature_entitlements", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id").notNull(),
  featureKey: text("feature_key").notNull(),
  grantedAt: timestamp("granted_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("feature_entitlements_user_feature_unique").on(table.userId, table.featureKey),
]);

export type FeatureEntitlement = typeof featureEntitlements.$inferSelect;
export type InsertFeatureEntitlement = typeof featureEntitlements.$inferInsert;

// Invoice credit grants — the authoritative record of every paid-invoice credit
// grant.  invoice_id is the PRIMARY KEY used by grantInvoiceCreditsAtomically
// as the DB-enforced uniqueness gate: only one INSERT can commit per invoiceId,
// so concurrent calls (different event types for the same charge, webhook +
// backfill, crash + retry) are all guaranteed to grant exactly once.
export const invoiceCreditGrants = pgTable("invoice_credit_grants", {
  invoiceId:   text("invoice_id").primaryKey(),
  userId:      text("user_id").notNull(),
  planName:    text("plan_name").notNull(),
  allotment:   integer("allotment").notNull(),
  graceRepaid: integer("grace_repaid").notNull().default(0),
  welcomeBonus: integer("welcome_bonus").notNull().default(0),
  grantedAt:   timestamp("granted_at").defaultNow().notNull(),
});

export type InvoiceCreditGrant = typeof invoiceCreditGrants.$inferSelect;
export type InsertInvoiceCreditGrant = typeof invoiceCreditGrants.$inferInsert;

export const invoiceReconciliationQueue = pgTable("invoice_reconciliation_queue", {
  invoiceId:      text("invoice_id").primaryKey(),
  eventId:        text("event_id"),
  customerId:     text("customer_id").notNull(),
  subscriptionId:  text("subscription_id").notNull(),
  amountPaid:     integer("amount_paid").notNull().default(0),
  status:         text("status").notNull().default("pending"),
  attempts:       integer("attempts").notNull().default(0),
  lastError:      text("last_error"),
  nextAttemptAt:  timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt:      timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type InvoiceReconciliation = typeof invoiceReconciliationQueue.$inferSelect;
export type InsertInvoiceReconciliation = typeof invoiceReconciliationQueue.$inferInsert;
