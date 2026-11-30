/**
 * Non-production billing smoke check.
 *
 * This starts a loopback-only fixture with an intentionally fake user,
 * subscription, customer, and price. It never connects to Clerk, Stripe, a
 * database, or a configured host. The shared smoke runner then executes the
 * same repair, local mirror, auth/me, credits, subscription, and Account-page
 * assertions used by smoke-billing-production.mjs.
 */

import { createBillingFixtureServer } from "./smoke-billing-fixture-server.mjs";
import { runBillingSmoke } from "./smoke-billing-check.mjs";
import { pathToFileURL } from "node:url";

const EXPECTED_PLAN = "Pro";

export function assertSafeFixtureEnvironment(env = process.env) {
  if (env.NODE_ENV === "production") {
    throw new Error("billing fixture is disabled when NODE_ENV=production");
  }
  if (env.BILLING_SMOKE_BASE_URL) {
    throw new Error("billing fixture does not accept BILLING_SMOKE_BASE_URL");
  }
  if (env.BILLING_SMOKE_CONFIRM === "production-billing-repair") {
    throw new Error("billing fixture cannot use the production repair acknowledgement");
  }
}

export async function main() {
  assertSafeFixtureEnvironment();
  const fixture = createBillingFixtureServer();
  try {
    const baseUrl = await fixture.start();
    const results = await runBillingSmoke({
      baseUrl,
      email: fixture.seed.user.email,
      expectedPlan: EXPECTED_PLAN,
      adminHeaders: { authorization: `Bearer ${fixture.sessions.admin}` },
      userHeaders: {
        authorization: `Bearer ${fixture.sessions.user}`,
        cookie: fixture.cookies.user,
      },
      userCookie: fixture.cookies.user,
    });
    console.log(JSON.stringify(results));
  } catch (error) {
    console.error(JSON.stringify({
      ...((error && typeof error === "object" && "results" in error) ? error.results : {}),
      passed: false,
      failure: true,
    }));
    process.exitCode = 1;
  } finally {
    await fixture.stop();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}