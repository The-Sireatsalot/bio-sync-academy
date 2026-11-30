// Deliberately independent of credit/grant helpers. This module only compares data.
// Reporting exceptions only: never alter the ledger or balance to acknowledge a finding.
export const ACKNOWLEDGED_LEDGER_ENTRY_IDS: readonly string[] = [
  "82b21bf8-af33-4b2e-821f-8c51052dd650",
];

export type AuditUser = { id: string; email: string | null; stripeCustomerId: string | null };
export type AuditGrant = {
  invoiceId: string; userId: string; email: string | null; allotment: number; graceRepaid: number;
};
export type AuditLedgerEntry = {
  id: string; userId: string; email: string | null; amount: number; invoiceId: string | null; createdAt: string;
};
export type AuditSnapshot = {
  capturedAt: string; environment: string; users: AuditUser[]; grants: AuditGrant[]; ledger: AuditLedgerEntry[];
};
export type AuditInvoice = {
  id: string; customerId: string; subscriptionId: string; amountPaid: number; currency: string;
  customerEmail: string | null; stripeLink: string;
};
export type InvoiceCreditMismatch = {
  kind: string; customerEmail: string | null; invoiceId: string | null;
  amount: number | null; currency: string | null; creditAmount: number | null;
  stripeLink: string | null; missing: string; ledgerEntryId?: string; createdAt?: string;
  acknowledged?: boolean;
};

export function compareInvoiceCredits(snapshot: AuditSnapshot, invoices: AuditInvoice[]) {
  const { users, grants, ledger } = snapshot;
  const grantsByInvoice = new Map(grants.map((grant) => [grant.invoiceId, grant]));
  const invoicesById = new Map(invoices.map((invoice) => [invoice.id, invoice]));
  const usersById = new Map(users.map((user) => [user.id, user]));
  const mismatches: InvoiceCreditMismatch[] = [];
  const report = (
    kind: string, invoiceId: string | null, email: string | null,
    missing: string, creditAmount: number | null = null,
  ) => {
    const invoice = invoiceId ? invoicesById.get(invoiceId) : undefined;
    const mismatch: InvoiceCreditMismatch = {
      kind, customerEmail: invoice?.customerEmail ?? email, invoiceId,
      amount: invoice?.amountPaid ?? null, currency: invoice?.currency ?? null,
      creditAmount, stripeLink: invoice?.stripeLink ?? (
        invoiceId ? `https://dashboard.stripe.com/invoices/${encodeURIComponent(invoiceId)}` : null
      ), missing,
    };
    mismatches.push(mismatch);
    return mismatch;
  };
  for (const invoice of invoices) {
    const owners = users.filter((user) => user.stripeCustomerId === invoice.customerId);
    if (!grantsByInvoice.has(invoice.id)) {
      report("missing_grant", invoice.id, owners[0]?.email ?? null, "invoice_credit_grants row");
    }
    if (!owners.length) {
      report("missing_local_customer", invoice.id, null, "local user linked to this Stripe customer");
    }
    const grant = grantsByInvoice.get(invoice.id);
    if (grant && !owners.some((user) => user.id === grant.userId)) {
      report("grant_owner_mismatch", invoice.id, grant.email, "grant owner matching the invoice's Stripe customer");
    }
  }
  for (const grant of grants) {
    if (!invoicesById.has(grant.invoiceId)) {
      report("grant_without_paid_subscription_invoice", grant.invoiceId, grant.email,
        "matching paid subscription invoice in the complete Stripe scan", grant.allotment);
    }
    const entries = ledger.filter((entry) => entry.invoiceId === grant.invoiceId && entry.userId === grant.userId);
    const expectedNet = grant.allotment - grant.graceRepaid;
    const actualNet = entries.reduce((total, entry) => total + entry.amount, 0);
    if (entries.length > 1) {
      report("duplicate_ledger_allotment", grant.invoiceId, grant.email,
        `one allotment ledger entry; found ${entries.length}`, actualNet);
    }
    if (actualNet !== expectedNet) {
      report("ledger_amount_mismatch", grant.invoiceId, grant.email,
        `net ledger credits ${expectedNet}; found ${actualNet}`, actualNet);
    }
  }
  for (const entry of ledger) {
    if (!entry.invoiceId) {
      const mismatch = report("unkeyed_ledger_allotment", null, entry.email,
        "invoice ID on historical subscription allotment; cannot prove payment linkage (potential excess grant)",
        entry.amount);
      mismatch.ledgerEntryId = entry.id;
      mismatch.createdAt = entry.createdAt;
      const customerId = usersById.get(entry.userId)?.stripeCustomerId;
      mismatch.stripeLink = customerId
        ? `https://dashboard.stripe.com/customers/${encodeURIComponent(customerId)}` : null;
    } else if (!grantsByInvoice.has(entry.invoiceId)) {
      const mismatch = report("ledger_without_grant", entry.invoiceId, entry.email,
        "invoice_credit_grants row for this ledger allotment", entry.amount);
      mismatch.ledgerEntryId = entry.id;
    }
  }
  return mismatches.map((mismatch) => ({
    ...mismatch,
    acknowledged: !!mismatch.ledgerEntryId && ACKNOWLEDGED_LEDGER_ENTRY_IDS.includes(mismatch.ledgerEntryId),
  }));
}

export async function runInvoiceCreditAudit(deps: {
  readSnapshot: () => Promise<AuditSnapshot>;
  listPaidSubscriptionInvoices: () => Promise<AuditInvoice[]>;
  log: (record: Record<string, unknown>) => void;
  emailMismatchSummary: (mismatches: InvoiceCreditMismatch[]) => Promise<void>;
}) {
  // A partial Stripe scan throws; it must never be treated as evidence of absent payments.
  const snapshot = await deps.readSnapshot();
  const invoices = await deps.listPaidSubscriptionInvoices();
  const mismatches = compareInvoiceCredits(snapshot, invoices);
  const unacknowledgedMismatches = mismatches.filter((mismatch) => !mismatch.acknowledged);
  const result = {
    event: "invoice_credit_audit_complete", readOnly: true,
    databaseSource: snapshot.environment, databaseCapturedAt: snapshot.capturedAt,
    paidSubscriptionInvoicesScanned: invoices.length, grantsScanned: snapshot.grants.length,
    ledgerAllotmentsScanned: snapshot.ledger.length,
    accounts: snapshot.users.map((user) => ({
      customerEmail: user.email,
      paidSubscriptionInvoices: invoices.filter((invoice) => invoice.customerId === user.stripeCustomerId).length,
      invoiceGrants: snapshot.grants.filter((grant) => grant.userId === user.id).length,
      ledgerAllotments: snapshot.ledger.filter((entry) => entry.userId === user.id).length,
    })),
    mismatchCount: mismatches.length, mismatches,
    acknowledgedCount: mismatches.length - unacknowledgedMismatches.length,
    unacknowledgedMismatchCount: unacknowledgedMismatches.length,
  };
  deps.log(result);
  let emailStatus: "not_needed" | "sent" | "failed" = "not_needed";
  if (unacknowledgedMismatches.length) {
    try {
      await deps.emailMismatchSummary(unacknowledgedMismatches);
      emailStatus = "sent";
      deps.log({ event: "invoice_credit_audit_email_sent", mismatchCount: unacknowledgedMismatches.length });
    } catch (error) {
      emailStatus = "failed";
      deps.log({
        event: "invoice_credit_audit_email_failed",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { ...result, emailStatus };
}
