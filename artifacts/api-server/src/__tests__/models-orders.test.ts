import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";

const mocks = vi.hoisted(() => ({
  insertRows: [] as any[],
  existingRows: [] as any[],
  insert: vi.fn(),
  select: vi.fn(),
  conflictTarget: { column: "checkoutSessionId" },
}));

vi.mock("@workspace/db", () => ({
  db: {
    insert: mocks.insert,
    select: mocks.select,
  },
  modelOrders: { checkoutSessionId: mocks.conflictTarget },
}));

vi.mock("drizzle-orm", () => ({
  desc: vi.fn(value => value),
  eq: vi.fn((column, value) => ({ column, value })),
  inArray: vi.fn((column, values) => ({ column, values })),
}));

vi.mock("../stripe/modelShopConfig", async (importOriginal) => ({
  ...await importOriginal<typeof import("../stripe/modelShopConfig")>(),
  MODEL_SHOP_FAMILY: "turner-syndrome-heart",
  MODEL_VARIANTS: {
    "small-no-stand": {
      id: "small-no-stand",
      name: "Small, no stand",
      testPriceId: "price_model_small",
      unitAmount: 14900,
      shippingAmount: 0,
      shippingLabel: "Free shipping",
    },
    "life-size-no-stand": {
      id: "life-size-no-stand",
      name: "Life-size, no stand",
      testPriceId: "price_model_life",
      unitAmount: 29900,
      shippingAmount: 0,
      shippingLabel: "Free shipping",
    },
    "life-size-engraved-stand": {
      id: "life-size-engraved-stand",
      name: "Life-size, with engraved wood stand",
      testPriceId: "price_model_stand",
      unitAmount: 39900,
      shippingAmount: 0,
      shippingLabel: "Free shipping",
    },
  },
}));

import { recordVerifiedModelOrder, verifyModelCheckoutSession } from "../lib/modelOrders";
import { MODEL_VARIANTS, MODEL_SHIPPING_POLICY_VERSION, MODEL_LEGACY_SHIPPING } from "../stripe/modelShopConfig";

function session(overrides: Record<string, unknown> = {}): Stripe.Checkout.Session {
  return {
    id: "cs_test_model_1",
    livemode: false,
    status: "complete",
    payment_status: "paid",
    mode: "payment",
    metadata: {
      purchase_type: "model",
      model_family: "turner-syndrome-heart",
      model_variant_id: "small-no-stand",
      model_variant_name: "Small, no stand",
      shipping_option: "US flat shipping $10 (placeholder)",
    },
    line_items: {
      object: "list",
      data: [{
        id: "li_model_1",
        object: "item",
        amount_subtotal: 14900,
        amount_total: 14900,
        currency: "usd",
        description: "Turner Syndrome Heart Model — Small, no stand",
        quantity: 1,
        price: { id: "price_model_small", unit_amount: 14900, currency: "usd" },
      }],
      has_more: false,
      url: "",
    },
    shipping_cost: { amount_subtotal: 1000, amount_tax: 0, amount_total: 1000, shipping_rate: null },
    amount_subtotal: 14900,
    amount_total: 15900,
    currency: "usd",
    payment_intent: "pi_test_model_1",
    shipping_details: {
      name: "Test Buyer",
      address: { line1: "1 Test St", line2: null, city: "Test City", state: "AZ", postal_code: "85000", country: "US" },
    },
    customer_details: { email: "buyer@example.test", name: "Test Buyer", address: null, phone: null, tax_exempt: "none", tax_ids: null },
    customer_email: "buyer@example.test",
    ...overrides,
  } as unknown as Stripe.Checkout.Session;
}

function configureInsert(returningRows: any[]) {
  const returning = vi.fn().mockResolvedValue(returningRows);
  const onConflictDoNothing = vi.fn().mockReturnValue({ returning });
  const values = vi.fn().mockReturnValue({ onConflictDoNothing });
  mocks.insert.mockReturnValue({ values });
  return { values, onConflictDoNothing, returning };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.insertRows = [];
  mocks.existingRows = [];
  mocks.select.mockImplementation(() => ({
    from: () => ({
      where: () => ({
        limit: async () => mocks.existingRows,
      }),
    }),
  }));
});

describe("sandbox model order validation and idempotency", () => {
  it.each(Object.values(MODEL_VARIANTS))("verifies new free-shipping and historical paid-shipping Sessions for $id", async variant => {
    const base = session();
    const items = { ...base.line_items!, data: [{ ...base.line_items!.data[0], price: {
      id: variant.testPriceId, currency: "usd", unit_amount: variant.unitAmount,
    } }] };
    const common = {
      ...base, amount_subtotal: variant.unitAmount, line_items: items,
      metadata: { ...base.metadata, model_variant_id: variant.id, model_variant_name: variant.name },
    };
    const legacy = MODEL_LEGACY_SHIPPING[variant.id];
    const old = verifyModelCheckoutSession({
      ...common, amount_total: variant.unitAmount + legacy.amount,
      metadata: { ...common.metadata, shipping_option: legacy.label },
      shipping_cost: { ...base.shipping_cost, amount_total: legacy.amount },
    } as unknown as Stripe.Checkout.Session);
    expect(old).toMatchObject({ paidAmount: variant.unitAmount + legacy.amount, shippingAmount: legacy.amount });
    const current = verifyModelCheckoutSession({
      ...common, amount_total: variant.unitAmount,
      metadata: { ...common.metadata, shipping_option: "Free shipping", shipping_policy_version: MODEL_SHIPPING_POLICY_VERSION },
      shipping_cost: { ...base.shipping_cost, amount_total: 0 },
    } as unknown as Stripe.Checkout.Session);
    expect(current).toMatchObject({ paidAmount: variant.unitAmount, shippingAmount: 0 });
    const insert = configureInsert([{ id: "new-order" }]);
    await recordVerifiedModelOrder(current);
    expect(insert.values).toHaveBeenCalledWith(expect.objectContaining({ status: "paid", shippingAmount: 0 }));
  });

  it("does not treat unknown shipping policies as legacy or free shipping", () => {
    const original = session();
    expect(() => verifyModelCheckoutSession(session({
      metadata: { ...original.metadata, shipping_policy_version: "unrecognized" },
    }))).toThrow();
  });
  it("accepts a paid allowlisted test session and stores its verified shipping and payment fields", () => {
    expect(verifyModelCheckoutSession(session())).toMatchObject({
      checkoutSessionId: "cs_test_model_1",
      variantId: "small-no-stand",
      variantName: "Small, no stand",
      paidAmount: 15900,
      shippingAmount: 1000,
      currency: "usd",
      livemode: false,
      customerEmail: "buyer@example.test",
      shippingAddressLine1: "1 Test St",
      shippingAddressCountry: "US",
    });
  });

  it.each([
    ["live mode", { livemode: true }],
    ["unpaid", { payment_status: "unpaid" }],
    ["not a model", { metadata: { purchase_type: "subscription" } }],
    ["wrong amount", { amount_total: 999 }],
    ["wrong Price ID", { line_items: { data: [{ quantity: 1, price: { id: "price_other", unit_amount: 14900, currency: "usd" } }], has_more: false } }],
  ])("rejects a session with %s", (_label, overrides) => {
    expect(() => verifyModelCheckoutSession(session(overrides))).toThrow();
  });

  it.each([
    ["AK", "99501"], ["HI", "96801"], ["PR", "00901"],
    ["GU", "96910"], ["VI", "00801"], ["AS", "96799"], ["MP", "96950"],
    ["FM", "96941"], ["MH", "96960"], ["PW", "96940"], ["AE", "09012"],
    [null, "85000"],
  ])("records a paid %s destination as needs_review", async (state, postal_code) => {
    const insert = configureInsert([{ id: "review-order", status: "needs_review" }]);
    const verified = verifyModelCheckoutSession(session({
      shipping_details: { name: "Test Buyer", address: { line1: "1 Test St", city: "Test City", state, postal_code, country: "US" } },
    }));
    await recordVerifiedModelOrder(verified);
    expect(insert.values).toHaveBeenCalledWith(expect.objectContaining({ status: "needs_review", paidAmount: 15900 }));
  });

  it("records a paid session with no shipping address for review rather than dropping it", async () => {
    const insert = configureInsert([{ id: "review-order" }]);
    await recordVerifiedModelOrder(verifyModelCheckoutSession(session({ shipping_details: null })));
    expect(insert.values).toHaveBeenCalledWith(expect.objectContaining({ status: "needs_review" }));
  });

  it("inserts only with the unique Checkout Session conflict guard", async () => {
    const row = { id: "order-1", checkoutSessionId: "cs_test_model_1", livemode: false };
    const insert = configureInsert([row]);
    const verified = verifyModelCheckoutSession(session());

    await expect(recordVerifiedModelOrder(verified)).resolves.toEqual({ order: row, created: true });
    expect(insert.values).toHaveBeenCalledWith(expect.objectContaining({
      checkoutSessionId: "cs_test_model_1",
      paidAmount: 15900,
      shippingAmount: 1000,
      livemode: false,
      status: "paid",
    }));
    expect(insert.values.mock.calls[0][0]).not.toHaveProperty("amountSubtotal");
    expect(insert.onConflictDoNothing).toHaveBeenCalledWith({ target: mocks.conflictTarget });
  });

  it("refuses a live-mode order at the database write boundary", async () => {
    const insert = configureInsert([]);
    const verified = verifyModelCheckoutSession(session());
    await expect(recordVerifiedModelOrder({ ...verified, livemode: true } as any)).rejects.toThrow();
    expect(insert.values).not.toHaveBeenCalled();
  });

  it("returns the original order on a duplicate session without replacing its state", async () => {
    const existing = { id: "order-existing", checkoutSessionId: "cs_test_model_1", status: "shipped", trackingNumber: "TRACK" };
    configureInsert([]);
    mocks.existingRows = [existing];

    await expect(recordVerifiedModelOrder(verifyModelCheckoutSession(session()))).resolves.toEqual({
      order: existing,
      created: false,
    });
  });
});
