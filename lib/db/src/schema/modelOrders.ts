import { boolean, integer, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const modelOrders = pgTable("model_orders", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  checkoutSessionId: text("checkout_session_id").notNull(),
  paymentIntentId: text("payment_intent_id"),
  modelFamily: text("model_family").notNull(),
  variantId: text("variant_id").notNull(),
  variantName: text("variant_name").notNull(),
  paidAmount: integer("paid_amount").notNull(),
  shippingAmount: integer("shipping_amount").notNull(),
  currency: text("currency").notNull(),
  livemode: boolean("livemode").notNull().default(false),
  customerName: text("customer_name"),
  customerEmail: text("customer_email"),
  shippingAddressLine1: text("shipping_address_line1"),
  shippingAddressLine2: text("shipping_address_line2"),
  shippingAddressCity: text("shipping_address_city"),
  shippingAddressState: text("shipping_address_state"),
  shippingAddressPostalCode: text("shipping_address_postal_code"),
  shippingAddressCountry: text("shipping_address_country"),
  status: text("status").notNull().default("paid"),
  trackingNumber: text("tracking_number"),
  trackingNotificationAttemptedAt: timestamp("tracking_notification_attempted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  uniqueIndex("model_orders_checkout_session_unique").on(table.checkoutSessionId),
]);

export type ModelOrder = typeof modelOrders.$inferSelect;
export type InsertModelOrder = typeof modelOrders.$inferInsert;
