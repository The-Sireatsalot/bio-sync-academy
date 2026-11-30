import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ proxy: vi.fn() }));
vi.mock("@replit/connectors-sdk", () => ({
  ReplitConnectors: class { proxy = mocks.proxy; },
}));
import { emailInvoiceCreditMismatches } from "../lib/invoiceCreditAuditEmail";

const finding = {
  kind: "missing_grant", customerEmail: "fixture@example.test", invoiceId: "in_fixture",
  amount: 1999, currency: "usd", creditAmount: null,
  stripeLink: "https://dashboard.stripe.com/invoices/in_fixture",
  missing: "invoice_credit_grants row",
};
beforeEach(() => { vi.clearAllMocks(); });
describe("Gmail audit summary", () => {
  it("sends exactly one summary to the fixed recipient with every finding", async () => {
    mocks.proxy.mockResolvedValue(new Response(JSON.stringify({ id: "gmail_fixture" }), { status: 200 }));
    await emailInvoiceCreditMismatches([finding, { ...finding, invoiceId: "in_second" }]);
    expect(mocks.proxy).toHaveBeenCalledTimes(1);
    const [connector, path, options] = mocks.proxy.mock.calls[0];
    expect(connector).toBe("google-mail");
    expect(path).toBe("/gmail/v1/users/me/messages/send");
    expect(options.method).toBe("POST");
    const raw = Buffer.from(JSON.parse(options.body).raw, "base64url").toString("utf8");
    expect(raw).toContain("To: chad.l.lewis@endgameenhancements.com\r\n");
    expect(raw).not.toMatch(/^(Cc|Bcc):/mi);
    for (const text of ["fixture@example.test", "in_fixture", "in_second", "1999 USD", finding.stripeLink, finding.missing]) {
      expect(raw).toContain(text);
    }
  });
  it("sends nothing on an empty result", async () => {
    await emailInvoiceCreditMismatches([]);
    expect(mocks.proxy).not.toHaveBeenCalled();
  });
  it("checks non-success status and does not retry a send", async () => {
    mocks.proxy.mockResolvedValue(new Response("failure", { status: 503 }));
    await expect(emailInvoiceCreditMismatches([finding])).rejects.toThrow("HTTP 503");
    expect(mocks.proxy).toHaveBeenCalledTimes(1);
  });
});
