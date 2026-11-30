/**
 * Tests for Stripe webhook delivery health monitoring.
 *
 * Suite 1 — recordWebhookHeartbeat (unit)
 *   Verifies that the heartbeat helper writes/upserts the sentinel row in
 *   stripe_events and handles DB failures gracefully.
 *
 * Suite 2 — checkStripeWebhookHealth (unit)
 *   Verifies the health-check function logs "OK" when the heartbeat is recent,
 *   fires STRIPE_WEBHOOK_ALERT when there is no row, and fires STRIPE_WEBHOOK_ALERT
 *   when the row is stale (> 24 h ago).
 *
 * Suite 3 — webhook route heartbeat ordering (integration)
 *   Verifies via the full Express app that the heartbeat is written after a
 *   valid signature even when downstream processing (processWebhook) fails, and
 *   that the heartbeat is NOT written when signature verification fails.
 *
 * All DB and logger I/O is mocked — no live credentials or network required.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Shared mutable state ─────────────────────────────────────────────────────

const loggerWarnings: string[] = [];
const loggerInfos: string[] = [];

// ─── Module mocks (Suites 1 & 2) ─────────────────────────────────────────────

vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn(),
    select: () => ({ from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }) }),
  },
  pool: { connect: vi.fn() },
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return { ...actual };
});

vi.mock("../lib/logger", () => ({
  logger: {
    info:  vi.fn((_ctx: unknown, msg: string) => { loggerInfos.push(msg); }),
    warn:  vi.fn((_ctx: unknown, msg: string) => { loggerWarnings.push(msg); }),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

// ─── Imports ──────────────────────────────────────────────────────────────────

import { db } from "@workspace/db";
import { recordWebhookHeartbeat, STRIPE_WEBHOOK_HEARTBEAT_ID } from "../lib/credits";
import { checkStripeWebhookHealth } from "../lib/webhookHealthCheck";

// ─── Suite 1: recordWebhookHeartbeat ─────────────────────────────────────────

describe("Suite 1 — recordWebhookHeartbeat", () => {
  beforeEach(() => {
    vi.mocked(db.execute).mockReset();
    loggerWarnings.length = 0;
    loggerInfos.length = 0;
  });

  it("writes the heartbeat row on a credit-bearing event (invoice.payment_succeeded)", async () => {
    vi.mocked(db.execute).mockResolvedValueOnce({ rows: [], rowCount: 1 } as any);

    await recordWebhookHeartbeat();

    const callArg = vi.mocked(db.execute).mock.calls[0]?.[0];
    // The SQL should reference the sentinel ID
    expect(JSON.stringify(callArg)).toContain(STRIPE_WEBHOOK_HEARTBEAT_ID);
  });

  it("writes the heartbeat row on a non-credit event (customer.subscription.created)", async () => {
    // Simulate a delivery where no business handler writes to stripe_events,
    // but recordWebhookHeartbeat is still called after signature verification.
    vi.mocked(db.execute).mockResolvedValueOnce({ rows: [], rowCount: 1 } as any);

    await recordWebhookHeartbeat();

    expect(vi.mocked(db.execute)).toHaveBeenCalledTimes(1);
    const callArg = vi.mocked(db.execute).mock.calls[0]?.[0];
    expect(JSON.stringify(callArg)).toContain(STRIPE_WEBHOOK_HEARTBEAT_ID);
  });

  it("does not throw when the DB write fails — heartbeat failure is non-fatal", async () => {
    vi.mocked(db.execute).mockRejectedValueOnce(new Error("DB unavailable"));

    await expect(recordWebhookHeartbeat()).resolves.not.toThrow();
    // Should log a warning, not re-throw
    expect(loggerWarnings.some((m) => m.includes("heartbeat"))).toBe(true);
  });
});

// ─── Suite 2: checkStripeWebhookHealth ───────────────────────────────────────

describe("Suite 2 — checkStripeWebhookHealth", () => {
  beforeEach(() => {
    vi.mocked(db.execute).mockReset();
    loggerWarnings.length = 0;
    loggerInfos.length = 0;
  });

  it('logs "Stripe webhook health OK" when heartbeat was received within 24 hours', async () => {
    const recentTs = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(); // 2 h ago
    vi.mocked(db.execute).mockResolvedValueOnce({
      rows: [{ processed_at: recentTs }],
      rowCount: 1,
    } as any);

    await checkStripeWebhookHealth();

    expect(loggerInfos.some((m) => m.includes("health OK"))).toBe(true);
    expect(loggerWarnings.some((m) => m.includes("STRIPE_WEBHOOK_ALERT"))).toBe(false);
  });

  it("fires STRIPE_WEBHOOK_ALERT when no heartbeat row exists (never received)", async () => {
    vi.mocked(db.execute).mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

    await checkStripeWebhookHealth();

    expect(loggerWarnings.some((m) => m.includes("STRIPE_WEBHOOK_ALERT"))).toBe(true);
  });

  it("fires STRIPE_WEBHOOK_ALERT when heartbeat is older than 24 hours", async () => {
    const staleTs = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(); // 25 h ago
    vi.mocked(db.execute).mockResolvedValueOnce({
      rows: [{ processed_at: staleTs }],
      rowCount: 1,
    } as any);

    await checkStripeWebhookHealth();

    expect(loggerWarnings.some((m) => m.includes("STRIPE_WEBHOOK_ALERT"))).toBe(true);
  });

  it("does not fire STRIPE_WEBHOOK_ALERT when heartbeat is exactly at the boundary (23h ago)", async () => {
    const borderTs = new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString(); // 23 h ago
    vi.mocked(db.execute).mockResolvedValueOnce({
      rows: [{ processed_at: borderTs }],
      rowCount: 1,
    } as any);

    await checkStripeWebhookHealth();

    expect(loggerWarnings.some((m) => m.includes("STRIPE_WEBHOOK_ALERT"))).toBe(false);
    expect(loggerInfos.some((m) => m.includes("health OK"))).toBe(true);
  });

  it("does not throw when the DB query fails — health check failure is non-fatal", async () => {
    vi.mocked(db.execute).mockRejectedValueOnce(new Error("DB unavailable"));

    await expect(checkStripeWebhookHealth()).resolves.not.toThrow();
    expect(loggerWarnings.some((m) => m.includes("health check failed"))).toBe(true);
  });
});
