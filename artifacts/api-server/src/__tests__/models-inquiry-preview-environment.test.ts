import { describe, expect, it } from "vitest";
import {
  MODELS_INQUIRY_PREVIEW_ENVIRONMENT_NAMES,
  prepareModelsInquiryPreviewEnvironment,
} from "../lib/modelsInquiryPreviewEnvironment";

describe("Models inquiry preview sanitized environment", () => {
  it("removes launcher bookkeeping without expanding the approved allowlist", () => {
    const env = { NODE_ENV: "development", PWD: "/fixture", SHLVL: "0" };
    prepareModelsInquiryPreviewEnvironment(env);
    expect(env).toEqual({ NODE_ENV: "development" });
    expect([...MODELS_INQUIRY_PREVIEW_ENVIRONMENT_NAMES].sort()).toEqual([
      "CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY", "DATABASE_URL", "HOME",
      "NODE_ENV", "PATH", "PORT", "SESSION_SECRET",
    ]);
  });

  it.each(["STRIPE_SECRET_KEY", "STRIPE_TEST_SECRET_KEY", "STRIPE_MODELS_WEBHOOK_SECRET", "stripe_other"])(
    "fails closed for %s without using its value",
    (name) => {
      expect(() => prepareModelsInquiryPreviewEnvironment({
        NODE_ENV: "development", [name]: "",
      })).toThrow("without Stripe environment variables");
    },
  );

  it.each([
    "REPL_IDENTITY", "REPLIT_CLI", "REPLIT_CONNECTORS_HOSTNAME",
    "REPLIT_CONNECTORS_AUDIENCE", "REPLIT_CONRUN", "UNEXPECTED_SETTING",
  ])("fails closed for connector or unexpected variable %s", (name) => {
    expect(() => prepareModelsInquiryPreviewEnvironment({
      NODE_ENV: "development", [name]: "",
    })).toThrow("outside its allowlist");
  });

  it("rejects a production launch", () => {
    expect(() => prepareModelsInquiryPreviewEnvironment({ NODE_ENV: "production" }))
      .toThrow("only in development");
  });
});
