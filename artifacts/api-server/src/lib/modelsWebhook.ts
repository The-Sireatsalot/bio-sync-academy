import type { Request, Response } from "express";
import type Stripe from "stripe";
import { emailNewModelOrder } from "./modelOrderEmail";
import {
  ModelOrderValidationError,
  recordVerifiedModelOrder,
  retrieveVerifiedModelSession,
} from "./modelOrders";
import { logger } from "./logger";
import { getModelTestStripeClient } from "../stripe/modelTestStripeClient";

export interface ModelsWebhookDependencies {
  getStripe: () => Stripe;
  recordOrder: typeof recordVerifiedModelOrder;
  notify: typeof emailNewModelOrder;
}

const defaultDependencies: ModelsWebhookDependencies = {
  getStripe: getModelTestStripeClient,
  recordOrder: recordVerifiedModelOrder,
  notify: emailNewModelOrder,
};

function requestLogger(req: Request) {
  return req.log ?? logger;
}

export function createModelsWebhookHandler(
  dependencies: ModelsWebhookDependencies = defaultDependencies,
) {
  return async (req: Request, res: Response): Promise<void> => {
    if (process.env.NODE_ENV !== "development") {
      res.status(404).json({ error: "Sandbox Models webhooks are development-only." });
      return;
    }
    const signatureHeader = req.headers["stripe-signature"];
    if (!signatureHeader) {
      res.status(400).json({ error: "Missing stripe-signature" });
      return;
    }
    if (!Buffer.isBuffer(req.body)) {
      res.status(400).json({ error: "Expected a raw Stripe webhook payload" });
      return;
    }

    const signingSecret = process.env.STRIPE_MODELS_WEBHOOK_SECRET;
    if (!signingSecret?.startsWith("whsec_")) {
      requestLogger(req).error("Models webhook signing secret is not configured");
      res.status(503).json({ error: "Models webhook is not configured." });
      return;
    }

    let stripe: Stripe;
    try {
      stripe = dependencies.getStripe();
    } catch {
      requestLogger(req).error("Models webhook test Stripe client is unavailable");
      res.status(503).json({ error: "Models webhook is not configured for sandbox processing." });
      return;
    }

    const signature = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(req.body, signature, signingSecret);
    } catch {
      res.status(400).json({ error: "Invalid Models webhook signature." });
      return;
    }

    if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    const eventSession = event.data.object as Stripe.Checkout.Session;
    if (
      event.livemode
      || eventSession.livemode !== false
      || eventSession.metadata?.purchase_type !== "model"
      || !eventSession.id.startsWith("cs_test_")
    ) {
      requestLogger(req).warn({ eventType: event.type }, "Ignoring non-sandbox or non-Models checkout event");
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    try {
      const { verified } = await retrieveVerifiedModelSession(stripe, eventSession.id);
      const result = await dependencies.recordOrder(verified);
      if (result.created) {
        try {
          await dependencies.notify(result.order);
        } catch (error) {
          requestLogger(req).error(
            { orderId: result.order.id, err: error instanceof Error ? error.message : "notification failed" },
            "Model order was saved but its notification failed",
          );
        }
      }
      res.status(200).json({ received: true, recorded: true, duplicate: !result.created });
    } catch (error) {
      if (error instanceof ModelOrderValidationError) {
        requestLogger(req).warn({ reason: error.reason }, "Ignoring invalid Models Checkout Session");
        res.status(200).json({ received: true, ignored: true });
        return;
      }
      requestLogger(req).error(
        { stage: "model_order_persistence", err: error instanceof Error ? error.message : "processing failed" },
        "Models webhook processing failed",
      );
      res.status(500).json({ error: "Could not record the model order. Stripe may retry this event." });
    }
  };
}
