import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => ({
  isAdmin: vi.fn(),
  getStripe: vi.fn(),
  listOrders: vi.fn(),
  listMissed: vi.fn(),
  retrieveVerified: vi.fn(),
  recordOrder: vi.fn(),
  findBySession: vi.fn(),
  notify: vi.fn(),
  trackingNotify: vi.fn(),
  update: vi.fn(),
  returning: vi.fn(),
  where: vi.fn(),
  set: vi.fn(),
  orderIdColumn: { name: "id" },
  liveColumn: { name: "livemode" },
  sessionColumn: { name: "checkoutSessionId" },
}));

vi.mock("../lib/admin", () => ({ isAdmin: mocks.isAdmin }));
vi.mock("../stripe/modelTestStripeClient", () => ({
  getModelTestStripeClient: mocks.getStripe,
  ModelTestStripeConfigurationError: class ModelTestStripeConfigurationError extends Error {},
}));
vi.mock("../lib/modelOrderEmail", () => ({
  emailNewModelOrder: mocks.notify,
  emailModelTrackingDetails: mocks.trackingNotify,
}));
vi.mock("../lib/modelOrders", () => ({
  findModelOrderBySession: mocks.findBySession,
  listMissedPaidModelSessions: mocks.listMissed,
  listModelOrders: mocks.listOrders,
  MODEL_ORDER_STATUSES: ["paid", "needs_review", "in_production", "shipped"],
  ModelOrderValidationError: class ModelOrderValidationError extends Error {
    reason = "invalid";
  },
  recordVerifiedModelOrder: mocks.recordOrder,
  retrieveVerifiedModelSession: mocks.retrieveVerified,
}));
vi.mock("@workspace/db", () => ({
  db: { update: mocks.update },
  modelOrders: {
    id: mocks.orderIdColumn,
    livemode: mocks.liveColumn,
    checkoutSessionId: mocks.sessionColumn,
  },
}));
vi.mock("drizzle-orm", () => ({
  and: vi.fn((...parts) => ({ parts })),
  eq: vi.fn((column, value) => ({ column, value })),
  isNull: vi.fn(column => ({ isNull: column })),
}));

import modelOrdersAdminRouter from "../routes/modelOrdersAdmin";

const row = {
  id: "1189f09e-7283-4f69-8a28-2fd0677f4af1",
  checkoutSessionId: "cs_test_model",
  variantName: "Small, no stand",
  paidAmount: 15900,
  shippingAmount: 1000,
  currency: "usd",
  livemode: false,
  status: "paid",
  shippingAddressLine1: "1 Test St",
  shippingAddressCity: "Hereford",
  shippingAddressState: "AZ",
  shippingAddressPostalCode: "85615",
  shippingAddressCountry: "US",
};

function makeApp() {
  const app = express();
  app.use(express.json(), modelOrdersAdminRouter);
  return app;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  mocks.isAdmin.mockResolvedValue(true);
  mocks.getStripe.mockReturnValue({});
  mocks.listOrders.mockResolvedValue([row]);
  mocks.listMissed.mockResolvedValue([]);
  mocks.retrieveVerified.mockResolvedValue({ verified: { checkoutSessionId: "cs_test_model" } });
  mocks.recordOrder.mockResolvedValue({ order: row, created: false });
  mocks.notify.mockResolvedValue(undefined);
  mocks.trackingNotify.mockResolvedValue(undefined);
  mocks.returning.mockResolvedValue([{ ...row, status: "shipped" }]);
  mocks.where.mockReturnValue({ returning: mocks.returning });
  mocks.set.mockReturnValue({ where: mocks.where });
  mocks.update.mockReturnValue({ set: mocks.set });
});

describe("admin-only sandbox model order routes", () => {
  it("returns 404 for every production order endpoint before admin, database, email or Stripe access", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const app = makeApp();
    expect((await request(app).get("/admin/model-orders")).status).toBe(404);
    expect((await request(app).get("/admin/model-orders/missed")).status).toBe(404);
    expect((await request(app).post("/admin/model-orders/import").send({ sessionId: "cs_test_fixture" })).status).toBe(404);
    expect((await request(app).patch(`/admin/model-orders/${row.id}`).send({ status: "shipped" })).status).toBe(404);
    for (const mock of [
      mocks.isAdmin, mocks.getStripe, mocks.listOrders, mocks.listMissed,
      mocks.retrieveVerified, mocks.recordOrder, mocks.notify, mocks.trackingNotify, mocks.update,
    ]) expect(mock).not.toHaveBeenCalled();
  });

  it("shows a newly imported Needs review order and notifies only on creation", async () => {
    const reviewOrder = { ...row, status: "needs_review", shippingAddressState: "AK", shippingAddressPostalCode: "99501" };
    mocks.recordOrder.mockResolvedValueOnce({ order: reviewOrder, created: true })
      .mockResolvedValueOnce({ order: reviewOrder, created: false });
    const app = makeApp();
    const first = await request(app).post("/admin/model-orders/import").send({ sessionId: "cs_test_model" });
    const duplicate = await request(app).post("/admin/model-orders/import").send({ sessionId: "cs_test_model" });
    expect(first.status).toBe(201);
    expect(first.body.order).toMatchObject({
      status: "needs_review", shippingReviewRequired: true,
      shippingReviewReason: "Alaska is outside the supported shipping area.",
    });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.created).toBe(false);
    expect(mocks.notify).toHaveBeenCalledTimes(1);
    expect(mocks.notify).toHaveBeenCalledWith(reviewOrder);
  });
  it("blocks a non-admin from the order list and Stripe scan", async () => {
    mocks.isAdmin.mockResolvedValue(false);
    const app = makeApp();

    expect((await request(app).get("/admin/model-orders")).status).toBe(403);
    expect((await request(app).get("/admin/model-orders/missed")).status).toBe(403);
    expect((await request(app).post("/admin/model-orders/import").send({ sessionId: "cs_test_model" })).status).toBe(403);
    expect(mocks.listOrders).not.toHaveBeenCalled();
    expect(mocks.listMissed).not.toHaveBeenCalled();
    expect(mocks.recordOrder).not.toHaveBeenCalled();
  });

  it("lists sandbox orders with an explicit TEST flag", async () => {
    const response = await request(makeApp()).get("/admin/model-orders");
    expect(response.status).toBe(200);
    expect(response.body.orders[0]).toMatchObject({ id: row.id, test: true, livemode: false });
  });

  it("imports a verified missed session idempotently and does not notify twice", async () => {
    const response = await request(makeApp())
      .post("/admin/model-orders/import")
      .send({ sessionId: "cs_test_model" });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ created: false, order: { id: row.id, test: true } });
    expect(mocks.recordOrder).toHaveBeenCalledTimes(1);
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("updates only sandbox records, including status and tracking number", async () => {
    const response = await request(makeApp())
      .patch(`/admin/model-orders/${row.id}`)
      .send({ status: "shipped", trackingNumber: "TRACK123" });

    expect(response.status).toBe(200);
    expect(mocks.set).toHaveBeenCalledWith(expect.objectContaining({
      status: "shipped",
      trackingNumber: "TRACK123",
      updatedAt: expect.any(Date),
    }));
    expect(mocks.where).toHaveBeenCalledWith(expect.objectContaining({
      parts: expect.arrayContaining([
        { column: mocks.orderIdColumn, value: row.id },
        { column: mocks.liveColumn, value: false },
      ]),
    }));
  });

  it("sends one tracking email when an admin marks a paid sandbox order shipped", async () => {
    const shipped = {
      ...row,
      customerEmail: "buyer@example.test",
      status: "shipped",
      trackingNumber: "TRACK123",
      trackingNotificationAttemptedAt: null,
    };
    const alreadyNotified = { ...shipped, trackingNotificationAttemptedAt: new Date() };
    mocks.returning
      .mockResolvedValueOnce([shipped])
      .mockResolvedValueOnce([shipped])
      .mockResolvedValueOnce([alreadyNotified]);
    const app = makeApp();

    await request(app).patch(`/admin/model-orders/${row.id}`)
      .send({ status: "shipped", trackingNumber: "TRACK123" });
    await request(app).patch(`/admin/model-orders/${row.id}`)
      .send({ status: "shipped", trackingNumber: "TRACK123" });

    expect(mocks.trackingNotify).toHaveBeenCalledTimes(1);
    expect(mocks.set).toHaveBeenCalledWith({ trackingNotificationAttemptedAt: expect.any(Date) });
  });
});
