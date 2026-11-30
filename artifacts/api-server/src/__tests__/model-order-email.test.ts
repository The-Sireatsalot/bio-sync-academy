import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ModelOrder } from "@workspace/db";

const mocks = vi.hoisted(() => ({
  proxy: vi.fn(),
}));

vi.mock("@replit/connectors-sdk", () => ({
  ReplitConnectors: class {
    proxy = mocks.proxy;
  },
}));

import { emailModelTrackingDetails, emailNewModelOrder } from "../lib/modelOrderEmail";

const order = {
  id: "order-fixture-id",
  variantName: "Life-size, no stand",
  paidAmount: 31400,
  currency: "usd",
  customerEmail: "buyer@example.test",
  shippingAddressLine1: "1 Private Address",
  paymentIntentId: "pi_fixture",
  status: "paid",
  shippingAddressCity: "Hereford",
  shippingAddressState: "AZ",
  shippingAddressCountry: "US",
  shippingAddressPostalCode: "85615",
} as ModelOrder;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.proxy.mockResolvedValue({
    ok: true,
    json: async () => ({ id: "gmail_message_fixture" }),
  });
});

describe("model order notification", () => {
  it("includes Needs review in the owner notification without exposing the buyer or full address", async () => {
    await emailNewModelOrder({ ...order, status: "needs_review", shippingAddressState: "AK", shippingAddressPostalCode: "99501" });
    expect(mocks.proxy).toHaveBeenCalledTimes(1);
    const message = Buffer.from(JSON.parse(mocks.proxy.mock.calls[0][2].body).raw, "base64url").toString("utf8");
    expect(message).toContain("Subject: New sandbox model order - Needs review");
    expect(message).toContain("Status: Needs review");
    expect(message).toContain("Alaska");
    expect(message).toContain("Do not produce or ship before review.");
    expect(message).not.toContain("buyer@example.test");
    expect(message).not.toContain("1 Private Address");
  });
  it("sends only the requested version, total, and order ID", async () => {
    await emailNewModelOrder(order);
    const [connector, path, init] = mocks.proxy.mock.calls[0];
    expect(connector).toBe("google-mail");
    expect(path).toBe("/gmail/v1/users/me/messages/send");
    const encoded = JSON.parse(init.body).raw.replace(/-/g, "+").replace(/_/g, "/");
    const message = Buffer.from(encoded, "base64").toString("utf8");
    expect(message).toContain("Life-size, no stand");
    expect(message).toContain("$314.00");
    expect(message).toContain("order-fixture-id");
    expect(message).not.toContain("buyer@example.test");
    expect(message).not.toContain("1 Private Address");
    expect(message).not.toContain("pi_fixture");
  });

  it("reports email failures to the caller so the webhook can log and remain successful", async () => {
    mocks.proxy.mockResolvedValue({ ok: false, status: 503 });
    await expect(emailNewModelOrder(order)).rejects.toThrow("HTTP 503");
  });

  it("sends tracking to the buyer without including their shipping address or payment details", async () => {
    await emailModelTrackingDetails({
      ...order,
      customerEmail: "buyer@example.test",
      trackingNumber: "TRACK-123",
    });
    const encoded = JSON.parse(mocks.proxy.mock.calls[0][2].body).raw.replace(/-/g, "+").replace(/_/g, "/");
    const message = Buffer.from(encoded, "base64").toString("utf8");
    expect(message).toContain("To: buyer@example.test");
    expect(message).toContain("TRACK-123");
    expect(message).toContain("Life-size, no stand");
    expect(message).not.toContain("1 Private Address");
    expect(message).not.toContain("pi_fixture");
  });
});
