import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(), end: vi.fn(), pool: vi.fn(), list: vi.fn(), mail: vi.fn(), balance: vi.fn(),
  grant: vi.fn(() => { throw new Error("Forbidden credit write"); }),
  add: vi.fn(() => { throw new Error("Forbidden credit write"); }),
  reconcile: vi.fn(() => { throw new Error("Forbidden credit write"); }),
}));
vi.mock("pg", () => ({
  Pool: class {
    constructor(options: unknown) { mocks.pool(options); }
    query = mocks.query;
    end = mocks.end;
  },
}));
vi.mock("../stripe/stripeClient", () => ({
  getUncachableStripeClient: async () => ({ invoices: { list: mocks.list }, balance: { retrieve: mocks.balance } }),
}));
// Traps are attached to the real helper module paths, not detached local spies.
vi.mock("../lib/credits", () => ({
  grantInvoiceCreditsAtomically: mocks.grant,
  grantSubscriptionCreditAllotment: mocks.grant,
  addCredits: mocks.add,
}));
vi.mock("../stripe/webhookHandlers", () => ({
  WebhookHandlers: { reconcileInvoiceCredit: mocks.reconcile },
}));
vi.mock("../lib/invoiceCreditAuditEmail", () => ({ emailInvoiceCreditMismatches: mocks.mail }));
import { INVOICE_AUDIT_SNAPSHOT_SQL, runInvoiceCreditAuditOnce } from "../lib/invoiceCreditAuditRuntime";

const data = {
  capturedAt: "2026-10-15T00:00:00Z", environment: "fixture",
  users: [{ id: "u1", email: "a@example.test", stripeCustomerId: "cus_a" }],
  grants: [], ledger: [],
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@localhost:1/fixture");
  mocks.balance.mockResolvedValue({ livemode: true });
  mocks.query.mockImplementation(async (sql: string) => {
    if (sql !== INVOICE_AUDIT_SNAPSHOT_SQL || !sql.trimStart().startsWith("SELECT")) {
      throw new Error("Forbidden database operation");
    }
    return { rows: [{ snapshot: data }] };
  });
  mocks.end.mockResolvedValue(undefined);
  mocks.mail.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());
describe("audit runtime read-only boundary", () => {
  it("only SELECTs, paginates paid invoices, excludes packs, and never calls write helpers", async () => {
    const paid = {
      id: "in_a", customer: "cus_a", subscription: "sub_a",
      amount_paid: 1999, currency: "usd", customer_email: "a@example.test", livemode: false,
    };
    mocks.list
      .mockResolvedValueOnce({ data: [paid], has_more: true })
      .mockResolvedValueOnce({ data: [{ ...paid, id: "in_pack", subscription: null }], has_more: false });
    await runInvoiceCreditAuditOnce();
    expect(mocks.pool).toHaveBeenCalledWith(expect.objectContaining({ options: "-c default_transaction_read_only=on" }));
    expect(mocks.query).toHaveBeenCalledTimes(1);
    expect(mocks.list.mock.calls).toEqual([
      [{ status: "paid", limit: 100 }],
      [{ status: "paid", limit: 100, starting_after: "in_a" }],
    ]);
    expect(mocks.mail).toHaveBeenCalledWith([expect.objectContaining({ kind: "missing_grant", invoiceId: "in_a" })]);
    for (const forbidden of [mocks.grant, mocks.add, mocks.reconcile]) expect(forbidden).not.toHaveBeenCalled();
    expect(mocks.end).toHaveBeenCalledTimes(1);
  });
  it("uses a production read-only snapshot without opening a database connection", async () => {
    mocks.list.mockResolvedValue({ data: [], has_more: false });
    const result = await runInvoiceCreditAuditOnce({ ...data, environment: "production" });
    expect(result.databaseSource).toBe("production");
    expect(mocks.pool).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it("fails a partial scan without sending a misleading report", async () => {
    mocks.list.mockRejectedValue(new Error("Stripe failed"));
    await expect(runInvoiceCreditAuditOnce()).rejects.toThrow("Stripe failed");
    expect(mocks.mail).not.toHaveBeenCalled();
    expect(mocks.end).toHaveBeenCalled();
    for (const forbidden of [mocks.grant, mocks.add, mocks.reconcile]) expect(forbidden).not.toHaveBeenCalled();
  });
  it("refuses production comparisons using a Stripe test key", async () => {
    mocks.balance.mockResolvedValue({ livemode: false });
    await expect(runInvoiceCreditAuditOnce({ ...data, environment: "production" }))
      .rejects.toThrow("Stripe test-mode");
    expect(mocks.mail).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });
});
