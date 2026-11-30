import { Router, type Response } from "express";
import { and, eq, isNull } from "drizzle-orm";
import { db, modelOrders } from "@workspace/db";
import { isAdmin } from "../lib/admin";
import {
  listMissedPaidModelSessions,
  listModelOrders,
  MODEL_ORDER_STATUSES,
  ModelOrderValidationError,
  recordVerifiedModelOrder,
  retrieveVerifiedModelSession,
} from "../lib/modelOrders";
import { emailModelTrackingDetails, emailNewModelOrder } from "../lib/modelOrderEmail";
import { getModelTestStripeClient, ModelTestStripeConfigurationError } from "../stripe/modelTestStripeClient";
import { getModelShippingReview } from "../lib/modelShippingPolicy";

const router = Router();

function requireDevelopment(res: Response): boolean {
  if (process.env.NODE_ENV === "development") return true;
  res.status(404).json({ error: "Sandbox model order management is development-only." });
  return false;
}

function validSessionId(value: unknown): value is string {
  return typeof value === "string" && /^cs_test_[A-Za-z0-9]+$/.test(value);
}

function safeOrderError(error: unknown): string {
  if (error instanceof ModelTestStripeConfigurationError) return "Sandbox Models checkout is not configured.";
  if (error instanceof ModelOrderValidationError) return "The Checkout Session is not a valid paid sandbox model order.";
  return "Model orders are temporarily unavailable. Please retry.";
}

router.get("/admin/model-orders", async (req, res): Promise<void> => {
  if (!requireDevelopment(res)) return;
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    const orders = await listModelOrders();
    res.set("Cache-Control", "no-store").json({
      orders: orders.map(order => ({ ...order, test: order.livemode === false, ...getModelShippingReview(order) })),
    });
  } catch (error) {
    req.log?.error({ err: error instanceof Error ? error.message : "database unavailable" }, "Model order list failed");
    res.status(503).json({ error: "Model orders are temporarily unavailable." });
  }
});

router.get("/admin/model-orders/missed", async (req, res): Promise<void> => {
  if (!requireDevelopment(res)) return;
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    const missed = await listMissedPaidModelSessions(getModelTestStripeClient());
    res.set("Cache-Control", "no-store").json({ sessions: missed });
  } catch (error) {
    req.log?.error({ err: error instanceof Error ? error.message : "Stripe scan failed" }, "Missed model order scan failed");
    res.status(503).json({ error: safeOrderError(error) });
  }
});

router.post("/admin/model-orders/import", async (req, res): Promise<void> => {
  if (!requireDevelopment(res)) return;
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const { sessionId } = req.body ?? {};
  if (
    !validSessionId(sessionId)
    || Object.keys(req.body ?? {}).some(key => key !== "sessionId")
  ) {
    res.status(400).json({ error: "A valid sandbox Checkout Session ID is required." });
    return;
  }

  try {
    const stripe = getModelTestStripeClient();
    const { verified } = await retrieveVerifiedModelSession(stripe, sessionId);
    const result = await recordVerifiedModelOrder(verified);
    if (result.created) {
      try {
        await emailNewModelOrder(result.order);
      } catch (error) {
        req.log?.error(
          { orderId: result.order.id, err: error instanceof Error ? error.message : "notification failed" },
          "Imported model order was saved but its notification failed",
        );
      }
    }
    res.status(result.created ? 201 : 200).json({
      order: { ...result.order, test: result.order.livemode === false, ...getModelShippingReview(result.order) },
      created: result.created,
    });
  } catch (error) {
    req.log?.error({ err: error instanceof Error ? error.message : "import failed" }, "Model order import failed");
    res.status(error instanceof ModelOrderValidationError ? 422 : 503).json({ error: safeOrderError(error) });
  }
});

router.patch("/admin/model-orders/:id", async (req, res): Promise<void> => {
  if (!requireDevelopment(res)) return;
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const body = req.body ?? {};
  const allowedKeys = new Set(["status", "trackingNumber"]);
  if (
    typeof id !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)
    || Object.keys(body).length === 0
    || Object.keys(body).some(key => !allowedKeys.has(key))
    || (body.status !== undefined && !MODEL_ORDER_STATUSES.includes(body.status))
    || (body.trackingNumber !== undefined
      && body.trackingNumber !== null
      && (typeof body.trackingNumber !== "string" || body.trackingNumber.length > 160))
  ) {
    res.status(400).json({ error: "Provide a valid status or tracking number." });
    return;
  }
  const update: Record<string, unknown> = { updatedAt: new Date() };
  if (body.status !== undefined) update.status = body.status;
  if (body.trackingNumber !== undefined) update.trackingNumber = body.trackingNumber?.trim() || null;

  try {
    const [order] = await db.update(modelOrders)
      .set(update)
      .where(and(eq(modelOrders.id, id), eq(modelOrders.livemode, false)))
      .returning();
    if (!order) {
      res.status(404).json({ error: "Sandbox model order not found." });
      return;
    }
    if (
      order.status === "shipped"
      && order.trackingNumber
      && order.customerEmail
      && !order.trackingNotificationAttemptedAt
    ) {
      const [notificationClaim] = await db.update(modelOrders)
        .set({ trackingNotificationAttemptedAt: new Date() })
        .where(and(
          eq(modelOrders.id, id),
          eq(modelOrders.livemode, false),
          eq(modelOrders.status, "shipped"),
          isNull(modelOrders.trackingNotificationAttemptedAt),
        ))
        .returning();
      if (notificationClaim) {
        try {
          await emailModelTrackingDetails(order);
        } catch (error) {
          req.log?.error(
            { orderId: order.id, err: error instanceof Error ? error.message : "notification failed" },
            "Shipped model order was saved but tracking email failed",
          );
        }
      }
    }
    res.json({ order: { ...order, test: true, ...getModelShippingReview(order) } });
  } catch (error) {
    req.log?.error({ err: error instanceof Error ? error.message : "update failed" }, "Model order update failed");
    res.status(503).json({ error: "Model order could not be updated." });
  }
});

export default router;
