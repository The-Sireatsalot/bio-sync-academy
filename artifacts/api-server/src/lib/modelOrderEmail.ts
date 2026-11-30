import { ReplitConnectors } from "@replit/connectors-sdk";
import type { ModelOrder } from "@workspace/db";
import { logger } from "./logger";
import { getModelShippingReview } from "./modelShippingPolicy";

const recipient = "chad.l.lewis@endgameenhancements.com";

function base64Url(value: string): string {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export async function emailNewModelOrder(order: ModelOrder): Promise<void> {
  const review = getModelShippingReview(order);
  const needsReview = order.status === "needs_review" || review.shippingReviewRequired;
  const total = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: order.currency.toUpperCase(),
  }).format(order.paidAmount / 100);
  const raw = [
    `To: ${recipient}`,
    needsReview ? "Subject: New sandbox model order - Needs review" : "Subject: New sandbox model order",
    "Content-Type: text/plain; charset=utf-8",
    "MIME-Version: 1.0",
    "",
    [
      "A new paid model order was recorded.",
      `Version: ${order.variantName}`,
      `Total: ${total}`,
      `Order ID: ${order.id}`,
      ...(needsReview ? [
        "Status: Needs review",
        review.shippingReviewReason ?? "Order requires review.",
        "Do not produce or ship before review.",
      ] : []),
    ].join("\n"),
  ].join("\r\n");

  const connectors = new ReplitConnectors();
  const response = await connectors.proxy("google-mail", "/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw: base64Url(raw) }),
  });
  if (!response.ok) {
    logger.error({ status: response.status, orderId: order.id }, "Model order notification delivery failed");
    throw new Error(`Gmail send failed with HTTP ${response.status}`);
  }
  const sent = await response.json() as { id?: string };
  if (!sent.id) throw new Error("Gmail response did not confirm a sent message ID.");
  logger.info({ messageId: sent.id, orderId: order.id }, "Model order notification sent");
}

export async function emailModelTrackingDetails(order: ModelOrder): Promise<void> {
  if (!order.customerEmail || !order.trackingNumber) {
    throw new Error("Customer email and tracking number are required for a tracking notice.");
  }
  const raw = [
    `To: ${order.customerEmail}`,
    "Subject: Your model order has shipped",
    "Content-Type: text/plain; charset=utf-8",
    "MIME-Version: 1.0",
    "",
    [
      "Your model order has shipped.",
      `Model: ${order.variantName}`,
      `Tracking number: ${order.trackingNumber.replace(/[\r\n]/g, " ")}`,
      `Order ID: ${order.id}`,
    ].join("\n"),
  ].join("\r\n");

  const connectors = new ReplitConnectors();
  const response = await connectors.proxy("google-mail", "/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw: base64Url(raw) }),
  });
  if (!response.ok) {
    logger.error({ status: response.status, orderId: order.id }, "Model tracking notification delivery failed");
    throw new Error(`Gmail send failed with HTTP ${response.status}`);
  }
  const sent = await response.json() as { id?: string };
  if (!sent.id) throw new Error("Gmail response did not confirm a sent tracking message ID.");
  logger.info({ messageId: sent.id, orderId: order.id }, "Model tracking notification sent");
}
