import { Pool } from "pg";
import { getUncachableStripeClient } from "../stripe/stripeClient";
import { emailInvoiceCreditMismatches } from "./invoiceCreditAuditEmail";
import { runInvoiceCreditAudit, type AuditInvoice, type AuditSnapshot } from "./invoiceCreditAudit";
import { logger } from "./logger";

// One statement gives a consistent snapshot. No row locks, DDL, or write helpers.
export const INVOICE_AUDIT_SNAPSHOT_SQL = `SELECT json_build_object(
  'capturedAt', now(), 'environment', 'DATABASE_URL (runtime)',
  'users', COALESCE((SELECT json_agg(json_build_object('id',id,'email',email,'stripeCustomerId',stripe_customer_id))
    FROM users WHERE stripe_customer_id IS NOT NULL OR id IN
      (SELECT user_id FROM invoice_credit_grants UNION SELECT user_id FROM credit_transactions WHERE type = 'subscription_allotment')), '[]'::json),
  'grants', COALESCE((SELECT json_agg(json_build_object('invoiceId',g.invoice_id,'userId',g.user_id,'email',u.email,'allotment',g.allotment,'graceRepaid',g.grace_repaid))
    FROM invoice_credit_grants g LEFT JOIN users u ON u.id=g.user_id), '[]'::json),
  'ledger', COALESCE((SELECT json_agg(json_build_object('id',t.id,'userId',t.user_id,'email',u.email,'amount',t.amount,'invoiceId',t.metadata->>'invoiceId','createdAt',t.created_at))
    FROM credit_transactions t LEFT JOIN users u ON u.id=t.user_id WHERE t.type = 'subscription_allotment'), '[]'::json)
) AS snapshot`;

export async function runInvoiceCreditAuditOnce(snapshot?: AuditSnapshot) {
  let pool: Pool | undefined;
  try {
    if (!snapshot) {
      if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
      pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        options: "-c default_transaction_read_only=on",
        max: 1,
        application_name: "invoice-credit-audit-readonly",
      });
    }
    const stripe = await getUncachableStripeClient();
    const balance = await stripe.balance.retrieve();
    if (snapshot?.environment === "production" && !balance.livemode) {
      throw new Error("Refusing to compare a production database snapshot with Stripe test-mode data");
    }
    const result = await runInvoiceCreditAudit({
      readSnapshot: async () => {
        if (snapshot) return snapshot;
        const response = await pool!.query<{ snapshot: AuditSnapshot }>(INVOICE_AUDIT_SNAPSHOT_SQL);
        return response.rows[0].snapshot;
      },
      listPaidSubscriptionInvoices: async () => {
        const invoices: AuditInvoice[] = [];
        let starting_after: string | undefined;
        // Account-wide, not just currently linked users: missed user/customer sync is auditable too.
        while (true) {
          const page = await stripe.invoices.list({
            status: "paid", limit: 100,
            ...(starting_after ? { starting_after } : {}),
          });
          for (const invoice of page.data) {
            const subscription = invoice.subscription;
            const subscriptionId = typeof subscription === "string" ? subscription : subscription?.id;
            if (!subscriptionId) continue; // One-time packs are not subscription allotments.
            const customerId = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
            if (!customerId) throw new Error(`Invoice ${invoice.id} has no customer`);
            invoices.push({
              id: invoice.id, customerId, subscriptionId, amountPaid: invoice.amount_paid,
              currency: invoice.currency, customerEmail: invoice.customer_email ?? null,
              stripeLink: `https://dashboard.stripe.com/${invoice.livemode ? "" : "test/"}invoices/${encodeURIComponent(invoice.id)}`,
            });
          }
          if (!page.has_more) break;
          if (!page.data.length) throw new Error("Stripe pagination incomplete: empty page with has_more");
          starting_after = page.data.at(-1)!.id;
        }
        return invoices;
      },
      log: (record) => logger.info(record, "Invoice credit audit"),
      emailMismatchSummary: emailInvoiceCreditMismatches,
    });
    console.log(JSON.stringify(result, null, 2));
    return result;
  } finally {
    await pool?.end();
  }
}
