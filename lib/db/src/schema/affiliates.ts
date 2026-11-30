import { pgTable, text, timestamp, integer, numeric } from "drizzle-orm/pg-core";

export const affiliates = pgTable("affiliates", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id"),
  name: text("name").notNull(),
  email: text("email").notNull(),
  socialHandle: text("social_handle").notNull(),
  platform: text("platform").notNull(),
  audienceSize: integer("audience_size").notNull(),
  niche: text("niche").notNull(),
  referralCode: text("referral_code").notNull().unique(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type Affiliate = typeof affiliates.$inferSelect;
export type InsertAffiliate = typeof affiliates.$inferInsert;

export const referralClicks = pgTable("referral_clicks", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  affiliateId: text("affiliate_id").notNull().references(() => affiliates.id),
  visitedAt: timestamp("visited_at").defaultNow(),
  userAgent: text("user_agent"),
  ip: text("ip"),
});

export type ReferralClick = typeof referralClicks.$inferSelect;
export type InsertReferralClick = typeof referralClicks.$inferInsert;

export const referralCommissions = pgTable("referral_commissions", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  affiliateId: text("affiliate_id").notNull().references(() => affiliates.id),
  referredUserId: text("referred_user_id").notNull(),
  stripeInvoiceId: text("stripe_invoice_id"),
  revenueAmount: numeric("revenue_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  commissionAmount: numeric("commission_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  billingPeriodStart: timestamp("billing_period_start"),
  billingPeriodEnd: timestamp("billing_period_end"),
  recordedAt: timestamp("recorded_at").defaultNow(),
});

export type ReferralCommission = typeof referralCommissions.$inferSelect;
export type InsertReferralCommission = typeof referralCommissions.$inferInsert;
