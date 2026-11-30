import { ReplitConnectors } from "@replit/connectors-sdk";
import type { InvoiceCreditMismatch } from "./invoiceCreditAudit";
import { logger } from "./logger";

const recipient = "chad.l.lewis@endgameenhancements.com";

function base64Url(value: string) {
  return Buffer.from(value, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function emailInvoiceCreditMismatches(mismatches: InvoiceCreditMismatch[]) {
  if (mismatches.length === 0) return;
  const body = mismatches.map((item, index) => [
    `${index + 1}. ${item.kind}`,
    `Customer: ${item.customerEmail ?? "(unknown)"}`,
    `Invoice: ${item.invoiceId}`,
    `Amount paid (minor units): ${item.amount == null ? "(unavailable)" : `${item.amount} ${item.currency?.toUpperCase()}`}`,
    `Ledger/grant credits: ${item.creditAmount ?? "(not applicable)"}`,
    `Stripe link: ${item.stripeLink ?? "(unavailable from Stripe)"}`,
    `Missing: ${item.missing}`,
    ...(item.ledgerEntryId ? [`Ledger entry: ${item.ledgerEntryId}`, `Created UTC: ${item.createdAt ?? "(unavailable)"}`] : []),
  ].join("\n")).join("\n\n");
  const raw = [
    `To: ${recipient}`,
    "Subject: Stripe invoice credit audit mismatches",
    "Content-Type: text/plain; charset=utf-8",
    "MIME-Version: 1.0",
    "",
    `Read-only invoice credit audit found ${mismatches.length} mismatch(es).\n\n${body}`,
  ].join("\r\n");
  const connectors = new ReplitConnectors();
  const response = await connectors.proxy("google-mail", "/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw: base64Url(raw) }),
  });
  if (!response.ok) {
    logger.error({ status: response.status }, "Invoice audit email delivery failed");
    throw new Error(`Gmail send failed with HTTP ${response.status}`);
  }
  const sent = await response.json() as { id?: string };
  if (!sent.id) throw new Error("Gmail response did not confirm a sent message ID; do not retry without checking Sent");
  logger.info({ messageId: sent.id }, "Invoice audit mismatch summary sent");
}
