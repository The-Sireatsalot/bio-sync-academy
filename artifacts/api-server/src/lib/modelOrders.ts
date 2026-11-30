import type Stripe from "stripe";
import { desc, eq, inArray } from "drizzle-orm";
import { db, modelOrders, type InsertModelOrder, type ModelOrder } from "@workspace/db";
import { MODEL_SHOP_FAMILY, MODEL_VARIANTS, MODEL_LEGACY_SHIPPING, MODEL_SHIPPING_POLICY_VERSION, type ModelVariantId } from "../stripe/modelShopConfig";
import { getModelShippingReview } from "./modelShippingPolicy";

export const MODEL_ORDER_STATUSES = ["paid", "needs_review", "in_production", "shipped"] as const;
export type ModelOrderStatus = typeof MODEL_ORDER_STATUSES[number];

export class ModelOrderValidationError extends Error {
  constructor(readonly reason: string) {
    super("Checkout Session is not a valid paid Models order.");
    this.name = "ModelOrderValidationError";
  }
}

export interface VerifiedModelSession extends Omit<InsertModelOrder, "id" | "createdAt" | "updatedAt" | "status" | "trackingNumber" | "livemode" | "modelFamily" | "currency"> {
  livemode: false;
  modelFamily: typeof MODEL_SHOP_FAMILY;
  currency: "usd";
  variantId: ModelVariantId;
  amountSubtotal: number;
}

function stripeId(value: string | { id: string } | null | undefined): string | null {
  if (typeof value === "string") return value;
  return value && typeof value === "object" ? value.id : null;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function verifyModelCheckoutSession(session: Stripe.Checkout.Session): VerifiedModelSession {
  if (session.livemode !== false) throw new ModelOrderValidationError("live_mode");
  if (session.status !== "complete" || session.payment_status !== "paid") {
    throw new ModelOrderValidationError("payment_not_complete");
  }
  if (session.mode !== "payment") throw new ModelOrderValidationError("not_one_time_payment");

  const metadata = session.metadata;
  if (metadata?.purchase_type !== "model" || metadata.model_family !== MODEL_SHOP_FAMILY) {
    throw new ModelOrderValidationError("not_model_purchase");
  }
  const variantId = metadata.model_variant_id;
  if (!variantId || !Object.hasOwn(MODEL_VARIANTS, variantId)) {
    throw new ModelOrderValidationError("unknown_variant");
  }
  const variant = MODEL_VARIANTS[variantId as ModelVariantId];
  const policyVersion = metadata.shipping_policy_version;
  if (policyVersion && policyVersion !== MODEL_SHIPPING_POLICY_VERSION) {
    throw new ModelOrderValidationError("unknown_shipping_policy");
  }
  const shippingPolicy = policyVersion
    ? { amount: variant.shippingAmount, label: variant.shippingLabel }
    : MODEL_LEGACY_SHIPPING[variant.id];
  if (
    !variant.testPriceId
    || metadata.model_variant_name !== variant.name
    || metadata.shipping_option !== shippingPolicy.label
  ) {
    throw new ModelOrderValidationError("configuration_mismatch");
  }

  const lineItems = session.line_items;
  if (!lineItems || lineItems.has_more || lineItems.data.length !== 1) {
    throw new ModelOrderValidationError("invalid_line_items");
  }
  const item = lineItems.data[0];
  const price = typeof item.price === "object" && item.price ? item.price : null;
  if (
    item.quantity !== 1
    || !price
    || price.id !== variant.testPriceId
    || price.unit_amount !== variant.unitAmount
    || price.currency !== "usd"
  ) {
    throw new ModelOrderValidationError("price_mismatch");
  }
  const shippingAmount = session.shipping_cost?.amount_total;
  if (
    session.currency !== "usd"
    || session.amount_subtotal !== variant.unitAmount
    || shippingAmount !== shippingPolicy.amount
    || session.amount_total !== variant.unitAmount + shippingPolicy.amount
  ) {
    throw new ModelOrderValidationError("amount_mismatch");
  }

  const shipping = session.shipping_details;
  const address = shipping?.address;
  const customerName = shipping?.name ?? session.customer_details?.name ?? null;
  const customerEmail = session.customer_details?.email ?? session.customer_email ?? null;
  // A paid, otherwise verified order with an unsupported/incomplete address
  // must be recorded for review rather than discarded after payment.
  if (
    !nonEmpty(customerName)
    || !nonEmpty(customerEmail)
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
  ) {
    throw new ModelOrderValidationError("customer_contact_missing");
  }

  return {
    checkoutSessionId: session.id,
    paymentIntentId: stripeId(session.payment_intent),
    modelFamily: MODEL_SHOP_FAMILY,
    variantId: variant.id,
    variantName: variant.name,
    paidAmount: variant.unitAmount + shippingPolicy.amount,
    shippingAmount: shippingPolicy.amount,
    currency: "usd",
    livemode: false,
    customerName,
    customerEmail,
    shippingAddressLine1: address?.line1 ?? null,
    shippingAddressLine2: address?.line2 ?? null,
    shippingAddressCity: address?.city ?? null,
    shippingAddressState: address?.state ?? null,
    shippingAddressPostalCode: address?.postal_code ?? null,
    shippingAddressCountry: address?.country ?? null,
    amountSubtotal: variant.unitAmount,
  };
}

export async function retrieveVerifiedModelSession(
  stripe: Stripe,
  sessionId: string,
): Promise<{ session: Stripe.Checkout.Session; verified: VerifiedModelSession }> {
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["line_items.data.price"],
  });
  return { session, verified: verifyModelCheckoutSession(session) };
}

/** The unique Checkout Session key makes webhook delivery and manual import race-safe. */
export async function recordVerifiedModelOrder(input: VerifiedModelSession): Promise<{
  order: ModelOrder;
  created: boolean;
}> {
  if (input.livemode !== false || input.modelFamily !== MODEL_SHOP_FAMILY) {
    throw new ModelOrderValidationError("non_sandbox_model_order");
  }
  const { amountSubtotal: _amountSubtotal, ...orderFields } = input;
  const insert: InsertModelOrder = {
    ...orderFields,
    status: getModelShippingReview(input).shippingReviewRequired ? "needs_review" : "paid",
    trackingNumber: null,
    trackingNotificationAttemptedAt: null,
  };
  const [created] = await db
    .insert(modelOrders)
    .values(insert)
    .onConflictDoNothing({ target: modelOrders.checkoutSessionId })
    .returning();
  if (created) return { order: created, created: true };

  const [existing] = await db
    .select()
    .from(modelOrders)
    .where(eq(modelOrders.checkoutSessionId, input.checkoutSessionId))
    .limit(1);
  if (!existing) throw new Error("Model order conflict did not return an existing order.");
  return { order: existing, created: false };
}

export async function findModelOrderBySession(sessionId: string): Promise<ModelOrder | null> {
  const [order] = await db
    .select()
    .from(modelOrders)
    .where(eq(modelOrders.checkoutSessionId, sessionId))
    .limit(1);
  return order ?? null;
}

export async function listModelOrders(): Promise<ModelOrder[]> {
  return db.select().from(modelOrders).orderBy(desc(modelOrders.createdAt)).limit(250);
}

export async function findExistingModelSessionIds(sessionIds: string[]): Promise<Set<string>> {
  if (sessionIds.length === 0) return new Set();
  const rows = await db
    .select({ checkoutSessionId: modelOrders.checkoutSessionId })
    .from(modelOrders)
    .where(inArray(modelOrders.checkoutSessionId, sessionIds));
  return new Set(rows.map(row => row.checkoutSessionId));
}

export function modelOrderIsTest(order: Pick<ModelOrder, "livemode">): boolean {
  return order.livemode === false;
}

export function modelSessionCandidate(session: Stripe.Checkout.Session): boolean {
  return session.livemode === false
    && session.mode === "payment"
    && session.status === "complete"
    && session.payment_status === "paid"
    && session.metadata?.purchase_type === "model"
    && session.metadata.model_family === MODEL_SHOP_FAMILY
    && !!session.metadata.model_variant_id
    && Object.hasOwn(MODEL_VARIANTS, session.metadata.model_variant_id);
}

export async function listMissedPaidModelSessions(stripe: Stripe): Promise<Array<{
  sessionId: string;
  variantId: string;
  variantName: string;
  paidAmount: number;
  shippingAmount: number;
  currency: string;
  createdAt: number;
}>> {
  const cutoff = Math.floor(Date.now() / 1000) - 90 * 24 * 60 * 60;
  const sessions = await stripe.checkout.sessions
    .list({ limit: 100, status: "complete", created: { gte: cutoff } })
    .autoPagingToArray({ limit: 1000 });
  const candidates = sessions.filter(modelSessionCandidate);
  const existing = await findExistingModelSessionIds(candidates.map(session => session.id));
  const missed: Array<{
    sessionId: string;
    variantId: string;
    variantName: string;
    paidAmount: number;
    shippingAmount: number;
    currency: string;
    createdAt: number;
  }> = [];

  for (const candidate of candidates) {
    if (existing.has(candidate.id)) continue;
    try {
      const { verified } = await retrieveVerifiedModelSession(stripe, candidate.id);
      missed.push({
        sessionId: candidate.id,
        variantId: verified.variantId,
        variantName: verified.variantName,
        paidAmount: verified.paidAmount,
        shippingAmount: verified.shippingAmount,
        currency: verified.currency,
        createdAt: candidate.created,
      });
    } catch (error) {
      if (!(error instanceof ModelOrderValidationError)) throw error;
    }
  }
  return missed.sort((a, b) => b.createdAt - a.createdAt);
}
