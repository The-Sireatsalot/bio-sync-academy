import { afterEach, describe, expect, it, vi } from "vitest";
import { areModelInquiriesEnabled, MODEL_ORDERING_TEXT, MODEL_QUOTE_HREF } from "./modelShop";
import { SUPPORT_EMAIL } from "./contact";

afterEach(() => vi.unstubAllEnvs());

describe("quote-only Models configuration", () => {
  it("uses the public contact constant and one ordering copy constant", () => {
    expect(new URL(MODEL_QUOTE_HREF).pathname).toBe(SUPPORT_EMAIL);
    expect(MODEL_QUOTE_HREF).toContain("subject=Quote%20request%3A%20Turner%20Syndrome%20Heart%20Model");
    expect(MODEL_QUOTE_HREF).not.toContain("+");
    expect(MODEL_ORDERING_TEXT).toBe("Ordering for schools, clinics and practices. We send a quote for each order and an invoice when it ships. Each model is made to order, and we can work with your organization's vendor and purchase order process. Prices shown are list prices; your quote confirms the final price, shipping and timing.");
  });

  it.each([undefined, "false", "TRUE", "1"])("defaults inquiry UI off unless explicitly enabled: %s", value => {
    vi.stubEnv("DEV", true);
    vi.stubEnv("FEATURE_MODEL_INQUIRIES", value);
    expect(areModelInquiriesEnabled()).toBe(false);
  });

  it("requires development and an explicitly enabled flag", () => {
    vi.stubEnv("DEV", true);
    vi.stubEnv("FEATURE_MODEL_INQUIRIES", "true");
    expect(areModelInquiriesEnabled()).toBe(true);
    vi.stubEnv("DEV", false);
    expect(areModelInquiriesEnabled()).toBe(false);
  });
});
