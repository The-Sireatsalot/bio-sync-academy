import { describe, expect, it } from "vitest";
// The repository's shared *.mjs declaration intentionally does not describe
// named exports; Vitest executes this JavaScript module directly.
// @ts-expect-error JS smoke scripts are runtime-tested below.
import {
  ACK,
  assertProductionAcknowledgement,
  parseSessionSetCookie,
  validateProductionUrl,
} from "../../scripts/smoke-maia-cookie-production.mjs";

describe("MAIA cookie production smoke safety guards", () => {
  it.each([
    "http://localhost:3000/",
    "https://127.0.0.1:3000/",
    "https://bio-sync.replit.dev/",
    "https://bio-sync.repl.co/",
  ])("rejects local, development, or non-HTTPS host %s", (baseUrl) => {
    expect(() => validateProductionUrl(baseUrl)).toThrow();
  });

  it("requires the explicit published-smoke acknowledgement", () => {
    expect(() => assertProductionAcknowledgement("")).toThrow(
      `set MAIA_COOKIE_SMOKE_CONFIRM=${ACK} to authorize the published smoke check`,
    );
    expect(() => assertProductionAcknowledgement(ACK)).not.toThrow();
  });

  it("requires the server-emitted session cookie to use the application-root path", () => {
    expect(() => parseSessionSetCookie("connect.sid=test; Path=/api; Secure")).toThrow(
      "published session cookie is not scoped to Path=/",
    );
    expect(parseSessionSetCookie("connect.sid=test; Path=/; Secure; HttpOnly; SameSite=None")).toMatchObject({
      name: "connect.sid",
      value: "test",
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "none",
    });
  });

  it("does not accept a request Cookie header as proof of cookie scope", () => {
    expect(() => parseSessionSetCookie("connect.sid=test")).toThrow(
      "published session cookie is not scoped to Path=/",
    );
  });
});