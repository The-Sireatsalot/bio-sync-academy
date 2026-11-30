/**
 * Integration-style DB test for storage.upsertSubscription().
 *
 * Creates a minimal `stripe` schema (or reuses an existing one) that mirrors
 * the production generated-column structure, then exercises the real SQL path
 * to verify:
 *
 *   1. INSERT populates the generated columns (status, customer, metadata) from _raw_data.
 *   2. planName is correctly injected into the generated `metadata` column.
 *   3. An existing row is fully replaced on conflict.
 *   4. getPlanName() returns the correct tier for both `active` and `trialing`
 *      subscriptions after the row is repaired.
 *
 * Safety contract:
 *   - The test tracks which schema/tables it creates and ONLY drops infrastructure
 *     it created itself. Pre-existing stripe tables are never dropped.
 *   - All test rows use ids prefixed `sub_inttest_` / `acct_inttest_` so they
 *     can be deleted precisely without affecting real data.
 *
 * No module-level mocks — this file exercises real code paths against the dev DB.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";

// ─── Guard: skip when DATABASE_URL is absent ─────────────────────────────────

const HAS_DB = !!process.env.DATABASE_URL;
const maybeDescribe = HAS_DB ? describe : describe.skip;

// ─── Real imports (no mocks) ─────────────────────────────────────────────────

import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { storage } from "../stripe/storage";
import { getPlanName } from "../lib/tierLimits";

// Unique test account ID — easy to target for cleanup.
const TEST_ACCOUNT_ID = "acct_inttest_upsert_sub_001";

// Track which infrastructure this test created so afterAll only drops its own.
let testCreatedSchema         = false;
let testCreatedAccountsTable  = false;
let testCreatedSubscriptionsTable = false;

// ─── Schema bootstrap / teardown ─────────────────────────────────────────────

maybeDescribe("storage.upsertSubscription — real DB integration", () => {
  beforeAll(async () => {
    // ── stripe schema ──────────────────────────────────────────────────────────
    const schemaCheck = await db.execute(sql`
      SELECT 1 FROM information_schema.schemata WHERE schema_name = 'stripe'
    `);
    if (!schemaCheck.rows.length) {
      await db.execute(sql`CREATE SCHEMA stripe`);
      testCreatedSchema = true;
    }

    // ── stripe.accounts ────────────────────────────────────────────────────────
    const accountsCheck = await db.execute(sql`
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'stripe' AND table_name = 'accounts'
    `);
    if (!accountsCheck.rows.length) {
      await db.execute(sql`CREATE TABLE stripe.accounts (id text PRIMARY KEY)`);
      testCreatedAccountsTable = true;
    }

    // Insert the test account (idempotent — ON CONFLICT DO NOTHING). The
    // canonical stripe-replit-sync schema derives id from _raw_data, while
    // this test also supports bootstrapping a minimal schema when no mirror
    // exists yet.
    const accountIdColumn = await db.execute(sql`
      SELECT is_generated
      FROM information_schema.columns
      WHERE table_schema = 'stripe'
        AND table_name = 'accounts'
        AND column_name = 'id'
    `);
    if (accountIdColumn.rows[0]?.is_generated === "ALWAYS") {
      await db.execute(sql`
        INSERT INTO stripe.accounts (_raw_data)
        VALUES (${JSON.stringify({ id: TEST_ACCOUNT_ID, type: "standard" })}::jsonb)
        ON CONFLICT (id) DO NOTHING
      `);
    } else {
      await db.execute(sql`
        INSERT INTO stripe.accounts (id) VALUES (${TEST_ACCOUNT_ID})
        ON CONFLICT (id) DO NOTHING
      `);
    }

    // ── stripe.subscriptions ───────────────────────────────────────────────────
    // Mirrors the production generated-column schema (migrations 0042, 0048, 0050).
    const subsCheck = await db.execute(sql`
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'stripe' AND table_name = 'subscriptions'
    `);
    if (!subsCheck.rows.length) {
      await db.execute(sql`
        CREATE TABLE stripe.subscriptions (
          _raw_data    jsonb,
          _account_id  text NOT NULL REFERENCES stripe.accounts(id),
          id           text GENERATED ALWAYS AS ((_raw_data->>'id')::text) STORED,
          status       text GENERATED ALWAYS AS ((_raw_data->>'status')::text) STORED,
          customer     text GENERATED ALWAYS AS ((_raw_data->>'customer')::text) STORED,
          metadata     jsonb GENERATED ALWAYS AS (_raw_data->'metadata') STORED,
          CONSTRAINT subscriptions_pkey PRIMARY KEY (id)
        )
      `);
      testCreatedSubscriptionsTable = true;
    }
  });

  afterAll(async () => {
    // ── Always: delete the specific test rows this suite inserted ─────────────
    // Uses a prefix pattern so only inttest rows are removed; real data is safe.
    await db.execute(sql`
      DELETE FROM stripe.subscriptions WHERE id LIKE 'sub_inttest_%'
    `);
    await db.execute(sql`
      DELETE FROM stripe.accounts WHERE id = ${TEST_ACCOUNT_ID}
    `);
    await db.execute(sql`DELETE FROM users WHERE id LIKE 'user_inttest_%'`);

    // ── Conditional: only drop infrastructure this test created ───────────────
    if (testCreatedSubscriptionsTable) {
      await db.execute(sql`DROP TABLE IF EXISTS stripe.subscriptions`);
    }
    if (testCreatedAccountsTable) {
      await db.execute(sql`DROP TABLE IF EXISTS stripe.accounts`);
    }
    if (testCreatedSchema) {
      await db.execute(sql`DROP SCHEMA IF EXISTS stripe CASCADE`);
    }
  });

  // ── Insert: new row ──────────────────────────────────────────────────────────

  it("inserts a new row and populates generated columns from _raw_data", async () => {
    const subId = "sub_inttest_new_001";

    await storage.upsertSubscription(subId, {
      status:   "active",
      customer: "cus_inttest_001",
      metadata: { existingKey: "preserved" },
    }, "Pro");

    const result = await db.execute(sql`
      SELECT id, status, customer, metadata
      FROM stripe.subscriptions
      WHERE id = ${subId}
    `);

    expect(result.rows).toHaveLength(1);
    const row = result.rows[0] as Record<string, unknown>;
    expect(row.id).toBe(subId);
    expect(row.status).toBe("active");
    expect(row.customer).toBe("cus_inttest_001");
    // planName is injected alongside any existing keys.
    expect((row.metadata as Record<string, string>).planName).toBe("Pro");
    expect((row.metadata as Record<string, string>).existingKey).toBe("preserved");
  });

  // ── Upsert: conflict replaces _raw_data, updating planName ──────────────────

  it("replaces an existing row on conflict and updates planName", async () => {
    const subId = "sub_inttest_upsert_001";

    await storage.upsertSubscription(subId, {
      status: "active", customer: "cus_inttest_002",
    }, "Pro");

    await storage.upsertSubscription(subId, {
      status: "active", customer: "cus_inttest_002", metadata: { otherKey: "also_preserved" },
    }, "Pro Plus");

    const result = await db.execute(sql`
      SELECT metadata FROM stripe.subscriptions WHERE id = ${subId}
    `);
    const meta = (result.rows[0] as Record<string, Record<string, string>>).metadata;
    expect(meta.planName).toBe("Pro Plus");
    expect(meta.otherKey).toBe("also_preserved");
  });

  // ── getPlanName: active subscription ────────────────────────────────────────

  it("getPlanName() returns the paid plan for an active subscription after row repair", async () => {
    const subId  = "sub_inttest_active_001";
    const userId = "user_inttest_active_001";

    await storage.upsertSubscription(subId, {
      status: "active", customer: "cus_inttest_003",
    }, "Pro");

    await db.execute(sql`
      INSERT INTO users (id, email, stripe_subscription_id)
      VALUES (${userId}, ${"inttest_active@test.com"}, ${subId})
      ON CONFLICT (id) DO UPDATE SET stripe_subscription_id = EXCLUDED.stripe_subscription_id
    `);

    const plan = await getPlanName(userId);
    expect(plan).toBe("Pro");
  });

  // ── getPlanName: trialing subscription ──────────────────────────────────────
  //
  // ACTIVE_STATUSES in admin.ts includes "trialing" and tierLimits.ts must be
  // consistent — getPlanName() must return the paid tier for trialing subs too.

  it("getPlanName() returns the paid plan for a trialing subscription after row repair", async () => {
    const subId  = "sub_inttest_trial_001";
    const userId = "user_inttest_trial_001";

    await storage.upsertSubscription(subId, {
      status: "trialing", customer: "cus_inttest_004",
    }, "Max");

    await db.execute(sql`
      INSERT INTO users (id, email, stripe_subscription_id)
      VALUES (${userId}, ${"inttest_trial@test.com"}, ${subId})
      ON CONFLICT (id) DO UPDATE SET stripe_subscription_id = EXCLUDED.stripe_subscription_id
    `);

    const plan = await getPlanName(userId);
    expect(plan).toBe("Max");
  });
});
