import { describe, expect, it } from "vitest";
import { isModelsInquiryPreviewRequestAllowed } from "../lib/modelsInquiryPreviewAllowlist";

describe("Models inquiry preview API allowlist", () => {
  it.each([
    ["GET", "/api/healthz"],
    ["GET", "/api/models/config"],
    ["POST", "/api/models/inquiries"],
    ["GET", "/api/auth/me"],
    ["POST", "/api/auth/logout"],
    ["GET", "/api/admin/model-inquiries"],
    ["PATCH", "/api/admin/model-inquiries/11111111-1111-4111-8111-111111111111"],
  ])("permits only the approved request: %s %s", (method, path) => {
    expect(isModelsInquiryPreviewRequestAllowed(method, path)).toBe(true);
  });

  it.each([
    ["POST", "/api/auth/login-dev"],
    ["GET", "/api/auth/logout"],
    ["POST", "/api/models/checkout"],
    ["POST", "/api/models/webhook"],
    ["POST", "/api/stripe/webhook"],
    ["GET", "/api/admin/model-orders"],
    ["GET", "/api/admin/model-inquiries/11111111-1111-4111-8111-111111111111"],
    ["PATCH", "/api/admin/model-inquiries"],
    ["GET", "/api/admin/users"],
    ["GET", "/api/credits"],
    ["POST", "/api/generation/pathway"],
    ["OPTIONS", "/api/models/inquiries"],
  ])("blocks every other API request: %s %s", (method, path) => {
    expect(isModelsInquiryPreviewRequestAllowed(method, path)).toBe(false);
  });
});
