import { describe, expect, it } from "vitest";
import {
  ACK,
  assertMatchingClerkIssuers,
  assertProductionAcknowledgement,
  CLERK_PREFLIGHT_FAILURE,
  preflightProductionSessions,
  validateProductionUrl,
} from "../../scripts/smoke-billing-production.mjs";
import { assertSafeFixtureEnvironment } from "../../scripts/smoke-billing-fixture.mjs";
import { createBillingFixtureServer } from "../../scripts/smoke-billing-fixture-server.mjs";

describe("billing smoke safety guards", () => {
  describe("production runner", () => {
    it.each([
      "http://localhost:3000/",
      "http://127.0.0.1:3000/",
      "http://[::1]:3000/",
      "https://bio-sync.replit.dev/",
      "https://bio-sync.repl.co/",
    ])("rejects local or development host %s", (baseUrl) => {
      expect(() => validateProductionUrl(baseUrl)).toThrow(
        "refusing to run against a local or development host",
      );
    });

    it("requires the production acknowledgement", () => {
      expect(() => assertProductionAcknowledgement("")).toThrow(
        "set BILLING_SMOKE_CONFIRM=production-billing-repair to authorize the live repair",
      );
      expect(() => assertProductionAcknowledgement(ACK)).not.toThrow();
    });

    it("rejects bearer sessions from different Clerk issuers before network access", () => {
      const token = (issuer: string) => [
        "header",
        Buffer.from(JSON.stringify({ iss: issuer })).toString("base64url"),
        "signature",
      ].join(".");

      expect(() => assertMatchingClerkIssuers(
        { authorization: `Bearer ${token("https://workspace.clerk.accounts.dev")}` },
        { authorization: `Bearer ${token("https://published.clerk.accounts.dev")}` },
      )).toThrow(`${CLERK_PREFLIGHT_FAILURE} (session issuers do not match)`);
    });

    it("rejects sessions that the published app does not accept", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify({ error: "Not authenticated" }), { status: 401 }),
      );

      await expect(preflightProductionSessions({
        baseUrl: new URL("https://bio-sync.example.com/"),
        adminHeaders: { authorization: "Bearer admin-session" },
        userHeaders: { authorization: "Bearer user-session" },
      })).rejects.toThrow(CLERK_PREFLIGHT_FAILURE);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0]?.[0]).toEqual(
        new URL("https://bio-sync.example.com/api/auth/me"),
      );
      fetchMock.mockRestore();
    });

    it("checks both supplied sessions before allowing the billing smoke to continue", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify({ id: "redacted", email: "redacted@example.com" }), { status: 200 }),
      );

      await expect(preflightProductionSessions({
        baseUrl: new URL("https://bio-sync.example.com/"),
        adminHeaders: { authorization: "Bearer admin-session" },
        userHeaders: { authorization: "Bearer user-session" },
      })).resolves.toBeUndefined();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      fetchMock.mockRestore();
    });
  });

  describe("seeded fixture", () => {
    it("refuses production mode", () => {
      expect(() => assertSafeFixtureEnvironment({ NODE_ENV: "production" })).toThrow(
        "billing fixture is disabled when NODE_ENV=production",
      );
    });

    it("refuses an externally supplied base URL", () => {
      expect(() => assertSafeFixtureEnvironment({
        NODE_ENV: "development",
        BILLING_SMOKE_BASE_URL: "https://billing.example.com/",
      })).toThrow("billing fixture does not accept BILLING_SMOKE_BASE_URL");
    });

    it("fixture server refuses production mode", () => {
      const previousNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "production";
      try {
        expect(() => createBillingFixtureServer()).toThrow(
          "billing fixture server cannot run in production",
        );
      } finally {
        if (previousNodeEnv === undefined) {
          delete process.env.NODE_ENV;
        } else {
          process.env.NODE_ENV = previousNodeEnv;
        }
      }
    });
  });
});