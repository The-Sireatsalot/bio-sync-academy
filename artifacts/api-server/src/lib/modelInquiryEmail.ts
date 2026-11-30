import type { ModelInquiry } from "@workspace/db";
import { logger } from "./logger";

const MODEL_INQUIRY_NOTIFICATION_RECIPIENT = "chad.l.lewis@endgameenhancements.com";

function base64Url(value: string): string {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function bodyValue(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).replace(/[\r\n]+/g, " ").trim();
}

export async function emailNewModelInquiry(inquiry: ModelInquiry): Promise<void> {
  const fields = inquiry.fields;
  const labels: Record<string, string> = inquiry.type === "school_quote"
    ? {
        name: "Name",
        organization: "Organization",
        role: "Role",
        email: "Reply email",
        phone: "Phone",
        modelVersion: "Model version",
        quantity: "Quantity",
        neededBy: "Needed by",
        purchaseDocument: "PO or invoice",
        taxExempt: "Tax-exempt status",
        notes: "Notes",
      }
    : {
        name: "Name",
        organization: "Organization",
        email: "Reply email",
        requestedAnatomy: "Requested anatomy",
        teachingUse: "Teaching use",
        quantity: "Quantity",
        notes: "Notes",
      };

  const title = inquiry.type === "school_quote"
    ? "New Models school quote request"
    : "New Models model suggestion";
  const lines = [
    title,
    `Inquiry ID: ${inquiry.id}`,
    ...Object.entries(labels)
      .filter(([key]) => fields[key] !== null && fields[key] !== undefined && fields[key] !== "")
      .map(([key, label]) => `${label}: ${bodyValue(fields[key])}`),
  ];
  const raw = [
    `To: ${MODEL_INQUIRY_NOTIFICATION_RECIPIENT}`,
    `Subject: ${title}`,
    "Content-Type: text/plain; charset=utf-8",
    "MIME-Version: 1.0",
    "",
    lines.join("\r\n"),
  ].join("\r\n");

  const { ReplitConnectors } = await import("@replit/connectors-sdk");
  const connectors = new ReplitConnectors();
  const response = await connectors.proxy("google-mail", "/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw: base64Url(raw) }),
  });
  if (!response.ok) {
    logger.error({ status: response.status, inquiryId: inquiry.id }, "Model inquiry notification delivery failed");
    throw new Error(`Gmail send failed with HTTP ${response.status}`);
  }
  const sent = await response.json() as { id?: string };
  if (!sent.id) throw new Error("Gmail response did not confirm a sent message ID.");
  logger.info({ messageId: sent.id, inquiryId: inquiry.id }, "Model inquiry notification sent");
}
