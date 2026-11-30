import { describe, expect, it } from "vitest";
import { isExactModelsLink, isLoginGateExemptPath } from "./LoginGate";

describe("public login-gate exceptions", () => {
  it("allows only the exact Models storefront path in addition to established public paths", () => {
    expect(isLoginGateExemptPath("/models")).toBe(true);

    for (const path of [
      "/",
      "/dashboard",
      "/account",
      "/maia",
      "/nclex",
      "/models/checkout",
      "/models/anything",
      "/models-extra",
      "/models/",
      "/modelsx",
      "/models-old",
      "/MODELS",
      "/models/../admin",
      "/%6dodels",
      "/admin",
    ]) {
      expect(isLoginGateExemptPath(path), `${path} must remain behind the gate`).toBe(false);
    }

    for (const path of ["/sign-in", "/sign-in/sso-callback", "/sign-up", "/pricing", "/privacy", "/terms", "/refund"]) {
      expect(isLoginGateExemptPath(path)).toBe(true);
    }
  });
});

describe("exact same-origin Models click exception", () => {
  const base = "https://preview.example.test/";

  it.each([
    "/models", "/models?utm_source=school", "/models#versions",
    "/models?utm_source=school#versions", "models",
    "https://preview.example.test/models?source=home",
    "//preview.example.test/models",
  ])("allows %s", href => {
    expect(isExactModelsLink(href, base)).toBe(true);
  });

  it.each([
    "/models/", "/models/?source=home", "/models/anything", "/modelsx",
    "/models-old", "/MODELS", "/models/../admin", "/models/%2e%2e/admin",
    "/other/../models", "/other/%2e%2e/models", "/%6dodels", "/models%2f",
    "/%2fmodels", "/models\\..\\admin", "https://other.example.test/models",
    "//other.example.test/models", "http://preview.example.test/models",
    "https://user:password@preview.example.test/models", "javascript:/models",
    "/admin", "/account", "/pricing", "/privacy", "/terms", "/refund",
  ])("does not exempt %s", href => {
    expect(isExactModelsLink(href, base)).toBe(false);
  });

  it("does not mistake a relative nested destination for /models", () => {
    expect(isExactModelsLink("models", `${base}account/`)).toBe(false);
  });

  it("preserves existing pricing and legal subpath exceptions", () => {
    for (const path of ["/pricing/details", "/privacy/details", "/terms/details", "/refund/details"]) {
      expect(isLoginGateExemptPath(path)).toBe(true);
    }
  });
});
