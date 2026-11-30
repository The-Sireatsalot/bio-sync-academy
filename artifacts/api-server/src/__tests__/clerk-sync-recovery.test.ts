/**
 * Tests for the Clerk sync recovery scheduler.
 *
 * Suite 1 — resolveClerkPlanStrict
 *   Verifies the strict resolver returns the correct plan and propagates errors
 *   instead of falling back to "free".
 *
 * Suite 2 — runClerkSyncRecovery
 *   Verifies the recovery pass:
 *   - Is a no-op when no flagged users exist.
 *   - Re-syncs active paid users and counts successes accurately.
 *   - Skips users when plan lookup throws (does NOT call syncClerkPlan).
 *   - Reports failure when syncClerkPlan returns { success: false }.
 *   - Handles a broken DB query gracefully.
 *
 * All external I/O is mocked — no live credentials or network required.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Hoisted mocks (must be declared before vi.mock factories run) ─────────────

const { mockPoolQuery, mockGetUser, mockGetSubscription, mockSyncClerkPlan } = vi.hoisted(() => ({
  mockPoolQuery:      vi.fn(),
  mockGetUser:        vi.fn(),
  mockGetSubscription: vi.fn(),
  mockSyncClerkPlan:  vi.fn(),
}));

// ─── Module mocks ─────────────────────────────────────────────────────────────

vi.mock("@workspace/db", () => ({
  db: {
    update: vi.fn(() => ({ set: vi.fn(() => ({ where: vi.fn() })) })),
  },
  pool: { query: mockPoolQuery },
  users: {},
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return { ...actual };
});

vi.mock("../lib/logger", () => ({
  logger: {
    info:  vi.fn(),
    warn:  vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock("../stripe/storage", () => ({
  storage: {
    getUser:         (...args: unknown[]) => mockGetUser(...args),
    getSubscription: (...args: unknown[]) => mockGetSubscription(...args),
  },
}));

vi.mock("../stripe/webhookHandlers", () => ({
  syncClerkPlan: (...args: unknown[]) => mockSyncClerkPlan(...args),
}));

// ─── Imports (after mocks are registered) ────────────────────────────────────

import { logger } from "../lib/logger";
import { resolveClerkPlanStrict, runClerkSyncRecovery } from "../lib/clerkSyncRecovery";

// ─── Suite 1: resolveClerkPlanStrict ─────────────────────────────────────────

describe("Suite 1 — resolveClerkPlanStrict", () => {
  beforeEach(() => {
    mockGetUser.mockReset();
    mockGetSubscription.mockReset();
  });

  it('returns "free" when the user has no stripe_subscription_id', async () => {
    mockGetUser.mockResolvedValueOnce({ id: "u1", stripeSubscriptionId: null });

    await expect(resolveClerkPlanStrict("u1")).resolves.toBe("free");
    expect(mockGetSubscription).not.toHaveBeenCalled();
  });

  it('returns "free" when the subscription exists but is cancelled', async () => {
    mockGetUser.mockResolvedValueOnce({ id: "u1", stripeSubscriptionId: "sub_1" });
    mockGetSubscription.mockResolvedValueOnce({ id: "sub_1", status: "canceled", metadata: {} });

    await expect(resolveClerkPlanStrict("u1")).resolves.toBe("free");
  });

  it("returns the recognised plan name for an active paid subscription", async () => {
    mockGetUser.mockResolvedValueOnce({ id: "u2", stripeSubscriptionId: "sub_2" });
    mockGetSubscription.mockResolvedValueOnce({
      id: "sub_2",
      status: "active",
      metadata: { planName: "Pro Plus" },
    });

    await expect(resolveClerkPlanStrict("u2")).resolves.toBe("Pro Plus");
  });

  it("returns \"Pro\" when subscription is active but plan name is unrecognised (never \"free\")", async () => {
    mockGetUser.mockResolvedValueOnce({ id: "u3", stripeSubscriptionId: "sub_3" });
    mockGetSubscription.mockResolvedValueOnce({
      id: "sub_3",
      status: "active",
      metadata: { planName: "enterprise_unknown" },
    });

    // Must NOT return "free" — that would revoke a paying customer.
    await expect(resolveClerkPlanStrict("u3")).resolves.toBe("Pro");
  });

  it("propagates getUser errors instead of falling back to free", async () => {
    mockGetUser.mockRejectedValueOnce(new Error("DB connection lost"));

    await expect(resolveClerkPlanStrict("u4")).rejects.toThrow("DB connection lost");
  });

  it("propagates getSubscription errors instead of falling back to free", async () => {
    mockGetUser.mockResolvedValueOnce({ id: "u5", stripeSubscriptionId: "sub_5" });
    mockGetSubscription.mockRejectedValueOnce(new Error("timeout"));

    await expect(resolveClerkPlanStrict("u5")).rejects.toThrow("timeout");
  });

  it('returns "free" for a trialing subscription that has ended (past_due)', async () => {
    mockGetUser.mockResolvedValueOnce({ id: "u6", stripeSubscriptionId: "sub_6" });
    mockGetSubscription.mockResolvedValueOnce({
      id: "sub_6", status: "past_due", metadata: { planName: "Pro" },
    });

    await expect(resolveClerkPlanStrict("u6")).resolves.toBe("free");
  });
});

// ─── Suite 2: runClerkSyncRecovery ────────────────────────────────────────────

describe("Suite 2 — runClerkSyncRecovery", () => {
  beforeEach(() => {
    mockPoolQuery.mockReset();
    mockGetUser.mockReset();
    mockGetSubscription.mockReset();
    mockSyncClerkPlan.mockReset();
    vi.mocked(logger.info).mockClear();
    vi.mocked(logger.warn).mockClear();
  });

  it("is a no-op when no users have a stuck sync flag", async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [] });

    await runClerkSyncRecovery();

    expect(mockSyncClerkPlan).not.toHaveBeenCalled();
    expect(vi.mocked(logger.info)).toHaveBeenCalledWith(
      expect.stringContaining("nothing to do"),
    );
  });

  it("re-syncs an active paid user and uses the real plan name", async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: "u1" }] });
    mockGetUser.mockResolvedValueOnce({ id: "u1", stripeSubscriptionId: "sub_1" });
    mockGetSubscription.mockResolvedValueOnce({
      id: "sub_1", status: "active", metadata: { planName: "Pro" },
    });
    mockSyncClerkPlan.mockResolvedValueOnce({ success: true });

    await runClerkSyncRecovery();

    expect(mockSyncClerkPlan).toHaveBeenCalledWith("u1", "Pro");
    // Logged pass-complete with successCount: 1
    expect(vi.mocked(logger.info)).toHaveBeenCalledWith(
      expect.objectContaining({ successCount: 1, failureCount: 0, skippedCount: 0 }),
      expect.stringContaining("pass complete"),
    );
  });

  it("does NOT call syncClerkPlan when plan lookup throws — leaves flag set to protect the user", async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: "u2" }] });
    mockGetUser.mockRejectedValueOnce(new Error("DB error"));

    await runClerkSyncRecovery();

    expect(mockSyncClerkPlan).not.toHaveBeenCalled();
    expect(vi.mocked(logger.warn)).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u2" }),
      expect.stringContaining("skipping user to avoid downgrade"),
    );
    expect(vi.mocked(logger.info)).toHaveBeenCalledWith(
      expect.objectContaining({ skippedCount: 1, successCount: 0, failureCount: 0 }),
      expect.stringContaining("pass complete"),
    );
  });

  it("counts a Clerk failure as a failure, not a success", async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: "u3" }] });
    mockGetUser.mockResolvedValueOnce({ id: "u3", stripeSubscriptionId: "sub_3" });
    mockGetSubscription.mockResolvedValueOnce({
      id: "sub_3", status: "active", metadata: { planName: "Max" },
    });
    mockSyncClerkPlan.mockResolvedValueOnce({ success: false });

    await runClerkSyncRecovery();

    expect(mockSyncClerkPlan).toHaveBeenCalledWith("u3", "Max");
    expect(vi.mocked(logger.info)).toHaveBeenCalledWith(
      expect.objectContaining({ failureCount: 1, successCount: 0 }),
      expect.stringContaining("pass complete"),
    );
  });

  it("processes remaining users when one user's plan lookup fails", async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: "u4" }, { id: "u5" }] });

    // u4: plan lookup fails
    mockGetUser.mockRejectedValueOnce(new Error("lookup failed"));

    // u5: succeeds
    mockGetUser.mockResolvedValueOnce({ id: "u5", stripeSubscriptionId: "sub_5" });
    mockGetSubscription.mockResolvedValueOnce({
      id: "sub_5", status: "trialing", metadata: { planName: "Pro Plus" },
    });
    mockSyncClerkPlan.mockResolvedValueOnce({ success: true });

    await runClerkSyncRecovery();

    // u4 was skipped; u5 was synced
    expect(mockSyncClerkPlan).toHaveBeenCalledTimes(1);
    expect(mockSyncClerkPlan).toHaveBeenCalledWith("u5", "Pro Plus");
    expect(vi.mocked(logger.info)).toHaveBeenCalledWith(
      expect.objectContaining({ successCount: 1, skippedCount: 1, failureCount: 0 }),
      expect.stringContaining("pass complete"),
    );
  });

  it("handles a broken DB query gracefully without throwing", async () => {
    mockPoolQuery.mockRejectedValueOnce(new Error("DB unavailable"));

    await expect(runClerkSyncRecovery()).resolves.not.toThrow();
    expect(vi.mocked(logger.warn)).toHaveBeenCalledWith(
      expect.objectContaining({ err: "DB unavailable" }),
      expect.stringContaining("DB query failed"),
    );
    expect(mockSyncClerkPlan).not.toHaveBeenCalled();
  });
});
