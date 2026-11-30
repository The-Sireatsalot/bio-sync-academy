import { afterEach, describe, expect, it, vi } from "vitest";
import { compareInvoiceCredits, runInvoiceCreditAudit, type AuditInvoice, type AuditSnapshot } from "../lib/invoiceCreditAudit";
import { startInvoiceCreditAuditScheduler } from "../lib/invoiceCreditAuditScheduler";

const snapshot = (): AuditSnapshot => ({
  capturedAt: "2026-10-15T00:00:00Z", environment: "fixture",
  users: [{ id: "u1", email: "a@example.test", stripeCustomerId: "cus_a" }],
  grants: [{ invoiceId: "in_a", userId: "u1", email: "a@example.test", allotment: 630, graceRepaid: 0 }],
  ledger: [{ id: "tx_a", userId: "u1", email: "a@example.test", amount: 630, invoiceId: "in_a", createdAt: "2026-10-15T00:00:00Z" }],
});
const invoice: AuditInvoice = {
  id: "in_a", customerId: "cus_a", subscriptionId: "sub_a", amountPaid: 1999,
  currency: "usd", customerEmail: "a@example.test", stripeLink: "https://dashboard.stripe.com/invoices/in_a",
};
const deps = (data = snapshot(), invoices = [invoice]) => ({
  readSnapshot: vi.fn().mockResolvedValue(data),
  listPaidSubscriptionInvoices: vi.fn().mockResolvedValue(invoices),
  log: vi.fn(),
  emailMismatchSummary: vi.fn().mockResolvedValue(undefined),
});

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe("read-only invoice comparison", () => {
  it("matches an invoice-keyed renewal even when the price did not change", async () => {
    const inputs = deps();
    const result = await runInvoiceCreditAudit(inputs);
    expect(result.mismatchCount).toBe(0);
    expect(result.emailStatus).toBe("not_needed");
    expect(inputs.emailMismatchSummary).not.toHaveBeenCalled();
  });
  it("reports every missing grant, including an unlinked customer", () => {
    const data = snapshot();
    data.grants = [];
    data.ledger = [];
    const result = compareInvoiceCredits(data, [invoice, { ...invoice, id: "in_b", customerId: "cus_b" }]);
    expect(result.map((row) => [row.kind, row.invoiceId])).toEqual([
      ["missing_grant", "in_a"], ["missing_grant", "in_b"], ["missing_local_customer", "in_b"],
    ]);
  });
  it("flags the historical three allotments / two payments case without hardcoding an account", () => {
    const data = snapshot();
    data.grants.push({ ...data.grants[0], invoiceId: "in_b" });
    data.ledger.push(
      { ...data.ledger[0], id: "tx_b", invoiceId: "in_b" },
      { ...data.ledger[0], id: "tx_legacy", invoiceId: null },
    );
    const result = compareInvoiceCredits(data, [invoice, { ...invoice, id: "in_b" }]);
    expect(result).toEqual([expect.objectContaining({
      kind: "unkeyed_ledger_allotment", creditAmount: 630, invoiceId: null, ledgerEntryId: "tx_legacy",
    })]);
  });
  it("prints the acknowledged ledger entry but does not send an email for it", async () => {
    const data = snapshot();
    data.ledger.push({
      ...data.ledger[0], id: "82b21bf8-af33-4b2e-821f-8c51052dd650", invoiceId: null,
    });
    const inputs = deps(data);
    const result = await runInvoiceCreditAudit(inputs);
    expect(result).toEqual(expect.objectContaining({
      mismatchCount: 1, acknowledgedCount: 1, unacknowledgedMismatchCount: 0,
      emailStatus: "not_needed",
      mismatches: [expect.objectContaining({
        ledgerEntryId: "82b21bf8-af33-4b2e-821f-8c51052dd650",
        kind: "unkeyed_ledger_allotment", acknowledged: true, creditAmount: 630,
      })],
    }));
    expect(inputs.log).toHaveBeenCalledWith(expect.objectContaining({
      mismatches: result.mismatches,
    }));
    expect(inputs.emailMismatchSummary).not.toHaveBeenCalled();
  });
  it("emails new findings even when the same account also has an acknowledged entry", async () => {
    const data = snapshot();
    data.ledger.push(
      { ...data.ledger[0], id: "82b21bf8-af33-4b2e-821f-8c51052dd650", invoiceId: null },
      { ...data.ledger[0], id: "tx_new_unacknowledged", invoiceId: null },
    );
    const inputs = deps(data);
    const result = await runInvoiceCreditAudit(inputs);
    expect(result).toEqual(expect.objectContaining({
      mismatchCount: 2, acknowledgedCount: 1, unacknowledgedMismatchCount: 1, emailStatus: "sent",
    }));
    expect(inputs.emailMismatchSummary).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ ledgerEntryId: "tx_new_unacknowledged", acknowledged: false }),
    ]);
    expect(result.mismatches).toHaveLength(2);
  });
  it("does not acknowledge a missing invoice grant merely because its ledger entry is acknowledged", async () => {
    const data = snapshot();
    data.grants = [];
    data.ledger[0].id = "82b21bf8-af33-4b2e-821f-8c51052dd650";
    const inputs = deps(data);
    const result = await runInvoiceCreditAudit(inputs);
    expect(result.mismatches.map(({ kind, acknowledged }) => ({ kind, acknowledged }))).toEqual([
      { kind: "missing_grant", acknowledged: false },
      { kind: "ledger_without_grant", acknowledged: true },
    ]);
    expect(inputs.emailMismatchSummary).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ kind: "missing_grant", acknowledged: false }),
    ]);
  });
  it("reports orphaned grants, duplicated ledger entries, wrong owners and inconsistent net amounts", () => {
    const data = snapshot();
    data.grants.push({ ...data.grants[0], invoiceId: "in_orphan" });
    data.ledger.push({ ...data.ledger[0], id: "tx_duplicate" });
    const result = compareInvoiceCredits(data, [{ ...invoice, customerId: "cus_other" }]);
    expect(result.map((row) => row.kind)).toEqual(expect.arrayContaining([
      "grant_owner_mismatch", "grant_without_paid_subscription_invoice",
      "duplicate_ledger_allotment", "ledger_amount_mismatch",
    ]));
  });
  it("accepts grace repayment without falsely requiring a full allotment ledger row", () => {
    const data = snapshot();
    data.grants[0].graceRepaid = 630;
    data.ledger = [];
    expect(compareInvoiceCredits(data, [invoice])).toEqual([]);
  });
  it("reports a ledger invoice with no grant record", () => {
    const data = snapshot();
    data.grants = [];
    expect(compareInvoiceCredits(data, [invoice]).map((row) => row.kind))
      .toEqual(["missing_grant", "ledger_without_grant"]);
  });
  it("logs email errors without failing or retrying a potentially delivered email", async () => {
    const inputs = deps(snapshot(), []);
    inputs.emailMismatchSummary.mockRejectedValue(new Error("fixture mail failure"));
    const result = await runInvoiceCreditAudit(inputs);
    expect(result.emailStatus).toBe("failed");
    expect(inputs.emailMismatchSummary).toHaveBeenCalledTimes(1);
    expect(inputs.log).toHaveBeenCalledWith(expect.objectContaining({ event: "invoice_credit_audit_email_failed" }));
  });
  it("does not report absent payments or email if the Stripe scan fails", async () => {
    const inputs = deps();
    inputs.listPaidSubscriptionInvoices.mockRejectedValue(new Error("Stripe unavailable"));
    await expect(runInvoiceCreditAudit(inputs)).rejects.toThrow("Stripe unavailable");
    expect(inputs.log).not.toHaveBeenCalled();
    expect(inputs.emailMismatchSummary).not.toHaveBeenCalled();
  });
});

describe("audit scheduler gate", () => {
  it("defaults off and does not start a timer or run the audit", () => {
    vi.stubEnv("FEATURE_INVOICE_CREDIT_AUDIT", "");
    const timer = vi.spyOn(globalThis, "setInterval");
    const run = vi.fn();
    startInvoiceCreditAuditScheduler(run);
    expect(timer).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
    timer.mockRestore();
  });
  it("only schedules with explicit true, never runs immediately, and rechecks the flag", async () => {
    vi.useFakeTimers();
    vi.stubEnv("FEATURE_INVOICE_CREDIT_AUDIT", "true");
    const run = vi.fn().mockResolvedValue(undefined);
    startInvoiceCreditAuditScheduler(run);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(1);
    vi.stubEnv("FEATURE_INVOICE_CREDIT_AUDIT", "false");
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
