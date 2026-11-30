import { Router } from "express";
import { getModelTestStripeClient, ModelTestStripeConfigurationError } from "../stripe/modelTestStripeClient";
import { CREDIT_PACK_PRICE_IDS } from "../stripe/priceConfig";
import { findModelOrderBySession, ModelOrderValidationError, retrieveVerifiedModelSession } from "../lib/modelOrders";
import { getModelShippingReview } from "../lib/modelShippingPolicy";
import {
  getPublicModelConfig,
  MODEL_SHIPPING_POLICY_TEXT,
  MODEL_SHIPPING_POLICY_VERSION,
  MODEL_VARIANTS,
  type ModelVariantId,
} from "../stripe/modelShopConfig";

const router = Router();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 5;
const requestsByIp = new Map<string, number[]>();

function isModelVariantId(value: unknown): value is ModelVariantId {
  return typeof value === "string" && Object.hasOwn(MODEL_VARIANTS, value);
}

router.get("/models/config", (_req, res): void => {
  res.set("Cache-Control", "no-store").json(getPublicModelConfig());
});

function allowCheckoutRequest(ip: string, now = Date.now()): boolean {
  const recent = (requestsByIp.get(ip) ?? []).filter(timestamp => now - timestamp < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    requestsByIp.set(ip, recent);
    return false;
  }
  recent.push(now);
  requestsByIp.set(ip, recent);

  if (requestsByIp.size > 10_000) {
    for (const [key, timestamps] of requestsByIp) {
      if (timestamps.every(timestamp => now - timestamp >= RATE_LIMIT_WINDOW_MS)) {
        requestsByIp.delete(key);
      }
    }
  }
  return true;
}

export function resetModelCheckoutRateLimitForTests(): void {
  requestsByIp.clear();
}

router.get("/models/checkout-session", async (req, res): Promise<void> => {
  if (process.env.NODE_ENV !== "development") {
    res.status(404).json({ error: "Sandbox checkout verification is development-only." });
    return;
  }
  const sessionId = req.query.session_id;
  if (typeof sessionId !== "string" || !/^cs_test_[A-Za-z0-9]+$/.test(sessionId)) {
    res.status(404).json({ error: "Verified model checkout not found." });
    return;
  }

  try {
    const stripe = getModelTestStripeClient();
    const { verified } = await retrieveVerifiedModelSession(stripe, sessionId);
    let order: Awaited<ReturnType<typeof findModelOrderBySession>> = null;
    let orderRecordAvailable = true;
    try {
      order = await findModelOrderBySession(sessionId);
    } catch (error) {
      orderRecordAvailable = false;
      req.log?.warn(
        { err: error instanceof Error ? error.message : "database unavailable" },
        "Verified model payment summary returned before order record lookup completed",
      );
    }
    res.set("Cache-Control", "no-store").json({
      sessionId,
      variantId: verified.variantId,
      variantName: verified.variantName,
      amountSubtotal: verified.amountSubtotal,
      shippingAmount: verified.shippingAmount,
      paidAmount: verified.paidAmount,
      currency: verified.currency,
      orderRecorded: !!order,
      orderRecordAvailable,
      orderId: order?.id ?? null,
      status: order?.status ?? null,
      ...getModelShippingReview(verified),
    });
  } catch (error) {
    if (error instanceof ModelOrderValidationError) {
      res.status(404).json({ error: "Verified model checkout not found." });
      return;
    }
    if (error instanceof ModelTestStripeConfigurationError) {
      req.log?.error(error.message);
      res.status(503).json({ error: "Sandbox checkout verification is unavailable." });
      return;
    }
    req.log?.warn({ err: error instanceof Error ? error.message : "session unavailable" }, "Model checkout verification failed");
    res.status(404).json({ error: "Verified model checkout not found." });
  }
});

router.post("/models/checkout", async (req, res): Promise<void> => {
  if (process.env.NODE_ENV !== "development") {
    res.status(404).json({ error: "Model checkout preview is only available in development." });
    return;
  }

  const body = req.body;
  const variantId = body?.variantId;
  if (!isModelVariantId(variantId) || Object.keys(body).some(key => !["variantId", "catalogVersion"].includes(key))) {
    res.status(400).json({ error: "Choose a valid model version to continue." });
    return;
  }
  if (body.catalogVersion !== getPublicModelConfig().catalogVersion) {
    res.status(409).json({ error: "Model details have changed. Refresh this page and choose your version again." });
    return;
  }

  const ip = req.ip || "unknown";
  if (!allowCheckoutRequest(ip)) {
    res.status(429).json({ error: "Too many checkout attempts. Please wait a few minutes and try again." });
    return;
  }

  try {
    const stripe = getModelTestStripeClient();
    const variant = MODEL_VARIANTS[variantId];
    const allPackPriceIds = new Set(Object.values(CREDIT_PACK_PRICE_IDS));
    if (!variant.testPriceId || allPackPriceIds.has(variant.testPriceId)) {
      req.log?.error({ variantId }, "model checkout is not safely configured");
      res.status(503).json({ error: "Model checkout is not configured yet. Please try again later." });
      return;
    }
    const price = await stripe.prices.retrieve(variant.testPriceId);
    if (price.id !== variant.testPriceId || price.livemode !== false || !price.active
      || price.unit_amount !== variant.unitAmount || price.currency !== "usd" || price.type !== "one_time") {
      res.status(409).json({ error: "Model price could not be confirmed. Refresh this page or contact us before ordering." });
      return;
    }

    const origin = `${req.protocol}://${req.get("host")}`;
    const shippingOption = variant.shippingLabel;
    const sessionMetadata = {
      purchase_type: "model",
      model_family: "turner-syndrome-heart",
      model_variant_id: variant.id,
      model_variant_name: variant.name,
      shipping_option: shippingOption,
      shipping_policy_version: MODEL_SHIPPING_POLICY_VERSION,
    };

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_creation: "always",
      line_items: [{ price: variant.testPriceId, quantity: 1 }],
      shipping_address_collection: { allowed_countries: ["US"] },
      custom_text: { submit: { message: MODEL_SHIPPING_POLICY_TEXT } },
      shipping_options: [{
        shipping_rate_data: {
          type: "fixed_amount",
          fixed_amount: { amount: variant.shippingAmount, currency: "usd" },
          display_name: shippingOption,
          metadata: {
            model_variant_id: variant.id,
            shipping_option: shippingOption,
            shipping_policy_version: MODEL_SHIPPING_POLICY_VERSION,
          },
        },
      }],
      metadata: sessionMetadata,
      payment_intent_data: { metadata: sessionMetadata },
      success_url: `${origin}/models?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/models?checkout=cancelled`,
    });

    if (!session.url) {
      res.status(502).json({ error: "Secure checkout could not be opened. Please try again." });
      return;
    }
    res.json({ url: session.url });
  } catch (error) {
    if (error instanceof ModelTestStripeConfigurationError) {
      req.log?.error(error.message);
      res.status(503).json({ error: "Models checkout is disabled: Stripe test mode is not configured." });
      return;
    }
    // Never log Stripe error objects: they may contain request credentials.
    req.log?.error({ variantId }, "model sandbox checkout session creation failed");
    res.status(503).json({ error: "Secure checkout is temporarily unavailable. Please try again." });
  }
});

export default router;
