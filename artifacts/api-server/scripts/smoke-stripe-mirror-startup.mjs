/**
 * Development-only smoke check for the published-shaped API bundle.
 *
 * The check creates a uniquely named temporary PostgreSQL database, starts the
 * bundled server against it, and verifies that startup creates the Stripe
 * migration ledger plus the accounts/subscriptions mirror before the process
 * is stopped. It never prints the database URL, database name, row contents,
 * account identities, or credentials.
 */

import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { readdir } from "node:fs/promises";
import { Client } from "pg";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const artifactDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundlePath = path.join(artifactDir, "dist", "index.mjs");
const loopbackHost = "127.0.0.1";
const startupTimeoutMs = 30_000;

function assertSafeEnvironment(env = process.env) {
  if (!env.DATABASE_URL) {
    throw new Error("stripe mirror startup smoke requires DATABASE_URL");
  }
  if (env.NODE_ENV === "production") {
    throw new Error("stripe mirror startup smoke is disabled when NODE_ENV=production");
  }
  if (env.BILLING_SMOKE_BASE_URL) {
    throw new Error("stripe mirror startup smoke does not accept BILLING_SMOKE_BASE_URL");
  }
}

function createDatabaseName() {
  return `biosync_stripe_smoke_${process.pid}_${randomBytes(8).toString("hex")}`;
}

function databaseUrlFor(databaseUrl, databaseName) {
  const url = new URL(databaseUrl);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

async function createTemporaryDatabase(databaseUrl, databaseName) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await client.end();
  }
}

async function dropTemporaryDatabase(databaseUrl, databaseName) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
      [databaseName],
    );
    await client.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
  } finally {
    await client.end();
  }
}

async function getLoopbackPort() {
  const server = createServer();
  server.listen(0, loopbackHost);
  await once(server, "listening");
  const address = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  if (!address || typeof address === "string") {
    throw new Error("smoke check could not reserve a loopback port");
  }
  return address.port;
}

async function waitForServer(port, child) {
  const deadline = Date.now() + startupTimeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error("bundled API exited before startup completed");
    }
    try {
      const response = await fetch(`http://${loopbackHost}:${port}/api/health`, {
        signal: AbortSignal.timeout(1_000),
      });
      // Any response proves that the process completed startup and is serving.
      if (response.status > 0) return;
    } catch {
      // The server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("bundled API did not start before the smoke-check timeout");
}

async function inspectStripeSchema(databaseUrl) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const result = await client.query(`
      SELECT
        to_regclass('stripe._migrations') IS NOT NULL AS migrations_table_exists,
        to_regclass('stripe.accounts') IS NOT NULL AS accounts_table_exists,
        to_regclass('stripe.subscriptions') IS NOT NULL AS subscriptions_table_exists,
        COALESCE((SELECT COUNT(*) FROM stripe._migrations), 0)::int AS migration_count
    `);
    const row = result.rows[0];
    return {
      migrationsTable: row.migrations_table_exists === true,
      accountsTable: row.accounts_table_exists === true,
      subscriptionsTable: row.subscriptions_table_exists === true,
      migrationCount: row.migration_count,
    };
  } finally {
    await client.end();
  }
}

async function countBundledMigrations() {
  const files = await readdir(path.join(artifactDir, "dist", "migrations"));
  return files.filter((file) => file.endsWith(".sql")).length;
}

async function stopChild(child) {
  if (child.exitCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([
    once(child, "exit"),
    new Promise((resolve) => setTimeout(resolve, 5_000)),
  ]);
  if (child.exitCode === null) {
    child.kill("SIGKILL");
    await Promise.race([
      once(child, "exit"),
      new Promise((resolve) => setTimeout(resolve, 1_000)),
    ]);
  }
}

export async function runStripeMirrorStartupSmoke(env = process.env) {
  assertSafeEnvironment(env);

  const sourceDatabaseUrl = env.DATABASE_URL;
  const databaseName = createDatabaseName();
  const isolatedDatabaseUrl = databaseUrlFor(sourceDatabaseUrl, databaseName);
  let child;
  let databaseCreated = false;

  try {
    await createTemporaryDatabase(sourceDatabaseUrl, databaseName);
    databaseCreated = true;

    const port = await getLoopbackPort();
    const childEnv = { ...env, NODE_ENV: "development", DATABASE_URL: isolatedDatabaseUrl, PORT: String(port) };
    for (const key of [
      "STRIPE_SECRET_KEY",
      "STRIPE_SK",
      "STRIPE_WEBHOOK_SECRET",
      "REPLIT_CONNECTORS_HOSTNAME",
      "REPL_IDENTITY",
      "WEB_REPL_RENEWAL",
    ]) {
      delete childEnv[key];
    }

    child = spawn(process.execPath, ["--enable-source-maps", bundlePath], {
      cwd: artifactDir,
      env: childEnv,
      stdio: ["ignore", "ignore", "ignore"],
    });
    await waitForServer(port, child);

    const schema = await inspectStripeSchema(isolatedDatabaseUrl);
    const bundledMigrationCount = await countBundledMigrations();
    if (
      !schema.migrationsTable ||
      !schema.accountsTable ||
      !schema.subscriptionsTable ||
      schema.migrationCount <= 0 ||
      schema.migrationCount !== bundledMigrationCount
    ) {
      throw new Error("Stripe mirror schema is incomplete after bundled API startup");
    }

    return {
      passed: true,
      serverStatus: "started",
      migrationsStatus: "complete",
      stripeMirror: "ready",
      migrationCount: schema.migrationCount,
      bundledMigrationCount,
      accountsTable: schema.accountsTable,
      subscriptionsTable: schema.subscriptionsTable,
    };
  } finally {
    await stopChild(child);
    if (databaseCreated) await dropTemporaryDatabase(sourceDatabaseUrl, databaseName);
  }
}

export async function main() {
  try {
    console.log(JSON.stringify(await runStripeMirrorStartupSmoke()));
  } catch (error) {
    console.error(JSON.stringify({
      passed: false,
      serverStatus: "failed",
      migrationsStatus: "unknown",
      stripeMirror: "unknown",
      failure: true,
    }));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}