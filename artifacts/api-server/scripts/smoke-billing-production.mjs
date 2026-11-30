/**
 * Guarded production smoke check for the billing repair flow.
 *
 * The assertions live in smoke-billing-check.mjs so the same checks can run
 * against the non-production seeded fixture. This entry point remains
 * production-only and requires an explicit acknowledgement.
 */

import { runBillingSmoke } from "./smoke-billing-check.mjs";
import { pathToFileURL } from "node:url";

export const ACK = "production-billing-repair";
export const CLERK_PREFLIGHT_FAILURE =
  "Clerk preflight failed: use admin and user sessions from the published Clerk instance; no billing repair was attempted";

function fail(message) {
  throw new Error(message);
}

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) fail(`missing ${name}`);
  return value;
}

export function validateProductionUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail("BILLING_SMOKE_BASE_URL must be a valid URL");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    fail("BILLING_SMOKE_BASE_URL must use http or https");
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname.endsWith(".replit.dev") ||
    hostname.endsWith(".repl.co")
  ) {
    fail("refusing to run against a local or development host");
  }
  return url;
}

function authHeaders(prefix, { browser = false } = {}) {
  const bearer = process.env[`BILLING_SMOKE_${prefix}_BEARER`]?.trim();
  const cookie = process.env[`BILLING_SMOKE_${prefix}_COOKIE`]?.trim();
  if (browser && !cookie) fail("missing BILLING_SMOKE_USER_COOKIE for Account page check");
  if (!bearer && !cookie) fail(`missing BILLING_SMOKE_${prefix}_BEARER or BILLING_SMOKE_${prefix}_COOKIE`);
  return {
    ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    ...(cookie ? { cookie } : {}),
  };
}

function bearerToken(headers) {
  const value = headers?.authorization;
  return typeof value === "string" && /^Bearer\s+/i.test(value)
    ? value.replace(/^Bearer\s+/i, "").trim()
    : null;
}

function issuerFromBearer(headers) {
  const token = bearerToken(headers);
  if (!token) return null;

  const payload = token.split(".")[1];
  if (!payload) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof decoded.iss === "string" && decoded.iss.trim()
      ? decoded.iss.trim().replace(/\/+$/, "")
      : null;
  } catch {
    return null;
  }
}

export function assertMatchingClerkIssuers(...headerSets) {
  const issuers = headerSets
    .map(issuerFromBearer)
    .filter(Boolean);

  if (issuers.length > 1 && issuers.some((issuer) => issuer !== issuers[0])) {
    fail(`${CLERK_PREFLIGHT_FAILURE} (session issuers do not match)`);
  }
}

async function assertPublishedClerkSession(baseUrl, headers) {
  let response;
  try {
    response = await fetch(new URL("/api/auth/me", baseUrl), {
      headers: {
        accept: "application/json",
        ...headers,
      },
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    fail(CLERK_PREFLIGHT_FAILURE);
  }

  if (response.status !== 200) {
    fail(CLERK_PREFLIGHT_FAILURE);
  }
}

export async function preflightProductionSessions({ baseUrl, adminHeaders, userHeaders }) {
  assertMatchingClerkIssuers(adminHeaders, userHeaders);
  await assertPublishedClerkSession(baseUrl, adminHeaders);
  await assertPublishedClerkSession(baseUrl, userHeaders);
}

export function assertProductionAcknowledgement(value = process.env.BILLING_SMOKE_CONFIRM) {
  if (value !== ACK) {
    fail("set BILLING_SMOKE_CONFIRM=production-billing-repair to authorize the live repair");
  }
}

export async function main() {
  assertProductionAcknowledgement();

  const baseUrl = validateProductionUrl(required("BILLING_SMOKE_BASE_URL"));
  const email = required("BILLING_SMOKE_ACCOUNT_EMAIL");
  const expectedPlan = required("BILLING_SMOKE_EXPECTED_PLAN");
  if (!["Pro", "Pro Plus", "Max"].includes(expectedPlan)) {
    fail("BILLING_SMOKE_EXPECTED_PLAN must be Pro, Pro Plus, or Max");
  }

  const adminHeaders = authHeaders("ADMIN");
  const userHeaders = authHeaders("USER", { browser: true });
  await preflightProductionSessions({ baseUrl, adminHeaders, userHeaders });

  return runBillingSmoke({
    baseUrl,
    email,
    expectedPlan,
    adminHeaders,
    userHeaders,
    userCookie: required("BILLING_SMOKE_USER_COOKIE"),
    chromium: process.env.BILLING_SMOKE_CHROMIUM,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const results = await main();
    console.log(JSON.stringify(results));
  } catch (error) {
    console.error(JSON.stringify({
      ...((error && typeof error === "object" && "results" in error) ? error.results : {}),
      passed: false,
      failure: true,
      error: error instanceof Error ? error.message : String(error),
    }));
    process.exitCode = 1;
  }
}