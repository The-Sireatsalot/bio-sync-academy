import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ proxy: vi.fn() }));
vi.mock("@replit/connectors-sdk", () => ({
  ReplitConnectors: class { proxy = mocks.proxy; },
}));
vi.mock("../lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn() } }));
import { emailNewModelInquiry } from "../lib/modelInquiryEmail";
import type { ModelInquiry } from "@workspace/db";

const row = {
  id: "fixture-inquiry", type: "different_model",
  fields: { name: "Fixture Teacher", email: "fixture@example.test", requestedAnatomy: "Kidneys", teachingUse: "Nursing", quantity: 1 },
} as unknown as ModelInquiry;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.proxy.mockResolvedValue({ ok: true, json: async () => ({ id: "fixture-message" }) });
});
describe("model inquiry notification fixture", () => {
  it("sends a plain-text owner-only notification through the existing Gmail connector", async () => {
    await emailNewModelInquiry(row);
    expect(mocks.proxy).toHaveBeenCalledTimes(1);
    const [provider, path, options] = mocks.proxy.mock.calls[0];
    expect(provider).toBe("google-mail");
    expect(path).toBe("/gmail/v1/users/me/messages/send");
    const raw = Buffer.from(JSON.parse(options.body).raw, "base64url").toString("utf8");
    expect(raw).toContain("To: chad.l.lewis@endgameenhancements.com");
    expect(raw).toContain("Content-Type: text/plain");
    expect(raw).toContain("Reply email: fixture@example.test");
    expect(raw).toContain("Inquiry ID: fixture-inquiry");
    expect(raw).not.toMatch(/\r\n(?:Cc|Bcc):/i);
  });
  it("reports failed delivery instead of claiming success", async () => {
    mocks.proxy.mockResolvedValue({ ok: false, status: 503 });
    await expect(emailNewModelInquiry(row)).rejects.toThrow("HTTP 503");
  });
});
