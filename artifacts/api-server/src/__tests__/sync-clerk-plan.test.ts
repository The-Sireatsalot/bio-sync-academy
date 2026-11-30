/**
 * Unit tests for syncClerkPlan in stripe/webhookHandlers.ts
 *
 * Verifies:
 *  1. clerkSyncFailedAt is written to the DB after all 3 attempts fail.
 *  2. clerkSyncFailedAt is cleared (set to null) when a subsequent call succeeds.
 *  3. A DB error in the flag-write path is swallowed (non-fatal).
 *
 * All external I/O (Clerk API, PostgreSQL) is mocked; _delayFn is replaced with
 * a no-op so tests run instantly.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Hoisted mutable state ─────────────────────────────────────────────────────

const { mockUpdateUser, mockDbUpdate } = vi.hoisted(() => {
  const mockDbUpdate = vi.fn();
  const mockUpdateUser = vi.fn();
  return { mockUpdateUser, mockDbUpdate };
});

// ─── Module mocks ──────────────────────────────────────────────────────────────

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: null }),
  clerkClient: {
    users: {
      updateUser: mockUpdateUser,
    },
  },
}));

vi.mock("@clerk/shared/keys", () => ({
  publishableKeyFromHost: () => "",
}));

vi.mock("@workspace/db", () => {
  const col = (name: string) => ({
    name,
    queryChunks: [],
    mapWith: () => {},
    mapFromDriverValue: (v: unknown) => v,
  });
  return {
    db: {
      execute: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
      select: () => ({
        from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
      }),
      // update(...).set(...).where(...) — each call returns a chainable object
      // that resolves when awaited.  mockDbUpdate is called at the final .where()
      // so tests can assert how many times a full update chain was invoked and
      // with what arguments.
      update: vi.fn().mockImplementation(() => ({
        set: vi.fn().mockImplementation((setArg: unknown) => ({
          where: vi.fn().mockImplementation((whereArg: unknown) => {
            return mockDbUpdate(setArg, whereArg);
          }),
        })),
      })),
    },
    pool: { connect: vi.fn() },
    users: {
      id: { name: "id" },
      email: { name: "email" },
      clerkSyncFailedAt: { name: "clerk_sync_failed_at" },
    },
  };
});

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn().mockReturnValue({ __eq: true }) };
});

vi.mock("@workspace/db/schema", () => ({ users: {}, referralCommissions: {} }));

vi.mock("../stripe/stripeClient", () => ({
  getStripeSync: vi.fn().mockResolvedValue({
    processWebhook: vi.fn().mockResolvedValue(undefined),
  }),
  getUncachableStripeClient: vi.fn().mockResolvedValue({}),
  getStripeCredentials: vi.fn().mockResolvedValue({ secretKey: "sk_test", webhookSecret: "whsec_test" }),
}));

vi.mock("../stripe/storage", () => ({
  storage: {
    getUserByStripeCustomerId: vi.fn().mockResolvedValue(null),
    clearUserSubscription: vi.fn().mockResolvedValue(undefined),
    getSubscription: vi.fn().mockResolvedValue(null),
    upsertSubscription: vi.fn().mockResolvedValue(undefined),
    updateUserStripeInfo: vi.fn().mockResolvedValue(undefined),
    upsertUser: vi.fn().mockResolvedValue(undefined),
    getUser: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    ensureUserCredits: vi.fn().mockResolvedValue(undefined),
    isStripeEventProcessed: vi.fn().mockResolvedValue(false),
    markStripeEventProcessed: vi.fn().mockResolvedValue(undefined),
    hasReceivedPaidCredits: vi.fn().mockResolvedValue(false),
    deductGraceDebt: vi.fn().mockImplementation(async (_uid: string, n: number) => n),
    addCredits: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("../routes/affiliates", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../routes/affiliates")>();
  return { ...actual, recordCommissionForInvoice: vi.fn().mockResolvedValue(undefined) };
});

vi.mock("../routes/webhooks", async () => {
  const { Router } = await import("express");
  return { default: Router() };
});

vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return { generateExtraPracticeForPathway: vi.fn().mockResolvedValue(undefined), default: Router() };
});

vi.mock("@workspace/integrations-openai-ai-server", () => ({ openai: null }));

// ─── Import under test (after all vi.mock() factories) ─────────────────────────

import { syncClerkPlan } from "../stripe/webhookHandlers";

// ─── Helpers ───────────────────────────────────────────────────────────────────

const noDelay = () => Promise.resolve();
const TEST_USER_ID = "user_sync_clerk_01";

// ─── Suite ─────────────────────────────────────────────────────────────────────

describe("syncClerkPlan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: mockDbUpdate resolves successfully
    mockDbUpdate.mockResolvedValue(undefined);
  });

  // ── Success path ─────────────────────────────────────────────────────────────

  it("calls clerkClient.users.updateUser with the correct userId and plan on the first attempt", async () => {
    mockUpdateUser.mockResolvedValueOnce({});

    await syncClerkPlan(TEST_USER_ID, "pro", noDelay);

    expect(mockUpdateUser).toHaveBeenCalledTimes(1);
    expect(mockUpdateUser).toHaveBeenCalledWith(TEST_USER_ID, {
      publicMetadata: { plan: "pro" },
    });
  });

  it("clears clerkSyncFailedAt (sets it to null) after a successful Clerk update", async () => {
    mockUpdateUser.mockResolvedValueOnce({});

    await syncClerkPlan(TEST_USER_ID, "pro", noDelay);

    // The DB update that clears the flag must be called exactly once.
    expect(mockDbUpdate).toHaveBeenCalledTimes(1);
    // The set argument must be { clerkSyncFailedAt: null }
    const [setArg] = mockDbUpdate.mock.calls[0];
    expect(setArg).toEqual({ clerkSyncFailedAt: null });
  });

  it("resolves without throwing even if the flag-clear DB call fails (non-fatal success path)", async () => {
    mockUpdateUser.mockResolvedValueOnce({});
    // Simulate a DB error when clearing the flag
    mockDbUpdate.mockRejectedValueOnce(new Error("DB connection lost"));

    await expect(syncClerkPlan(TEST_USER_ID, "pro", noDelay)).resolves.toEqual({ success: true });
  });

  it("does NOT write clerkSyncFailedAt when the Clerk call succeeds on the first attempt", async () => {
    mockUpdateUser.mockResolvedValueOnce({});

    await syncClerkPlan(TEST_USER_ID, "pro", noDelay);

    // The only DB update should be the clear (null), never a failure timestamp.
    for (const call of mockDbUpdate.mock.calls) {
      const [setArg] = call;
      expect(setArg).not.toMatchObject(
        expect.objectContaining({ clerkSyncFailedAt: expect.any(Date) }),
      );
    }
  });

  // ── Retry path ───────────────────────────────────────────────────────────────

  it("retries up to 3 times before giving up when Clerk consistently fails", async () => {
    mockUpdateUser.mockRejectedValue(new Error("Clerk 503"));

    await syncClerkPlan(TEST_USER_ID, "pro", noDelay);

    expect(mockUpdateUser).toHaveBeenCalledTimes(3);
  });

  it("succeeds and clears the flag if the second attempt succeeds after one failure", async () => {
    mockUpdateUser
      .mockRejectedValueOnce(new Error("transient"))
      .mockResolvedValueOnce({});

    await syncClerkPlan(TEST_USER_ID, "pro", noDelay);

    // Should not have written a failure timestamp
    for (const call of mockDbUpdate.mock.calls) {
      const [setArg] = call;
      expect(setArg).not.toMatchObject(
        expect.objectContaining({ clerkSyncFailedAt: expect.any(Date) }),
      );
    }
    // The clear call must have been made
    const clearCall = mockDbUpdate.mock.calls.find(([s]) => s.clerkSyncFailedAt === null);
    expect(clearCall).toBeDefined();
  });

  // ── Permanent-failure path ───────────────────────────────────────────────────

  it("writes a clerkSyncFailedAt Date to the DB when all 3 attempts fail", async () => {
    mockUpdateUser.mockRejectedValue(new Error("Clerk always down"));

    await syncClerkPlan(TEST_USER_ID, "pro", noDelay);

    // Exactly one DB update call should have been made — to write the failure flag.
    expect(mockDbUpdate).toHaveBeenCalledTimes(1);
    const [setArg] = mockDbUpdate.mock.calls[0];
    expect(setArg).toMatchObject({ clerkSyncFailedAt: expect.any(Date) });
  });

  it("does NOT write clerkSyncFailedAt: null when all attempts fail (no premature clear)", async () => {
    mockUpdateUser.mockRejectedValue(new Error("Clerk always down"));

    await syncClerkPlan(TEST_USER_ID, "pro", noDelay);

    for (const call of mockDbUpdate.mock.calls) {
      const [setArg] = call;
      expect(setArg).not.toEqual({ clerkSyncFailedAt: null });
    }
  });

  it("resolves without throwing even when all attempts fail (webhook must receive 200)", async () => {
    mockUpdateUser.mockRejectedValue(new Error("Clerk always down"));

    await expect(syncClerkPlan(TEST_USER_ID, "pro", noDelay)).resolves.toEqual({ success: false });
  });

  it("resolves without throwing when all attempts fail AND the DB flag-write fails too (doubly non-fatal)", async () => {
    mockUpdateUser.mockRejectedValue(new Error("Clerk always down"));
    mockDbUpdate.mockRejectedValue(new Error("DB also down"));

    await expect(syncClerkPlan(TEST_USER_ID, "pro", noDelay)).resolves.toEqual({ success: false });
  });

  // ── Subsequent-success clears a previous failure ──────────────────────────────

  it("clears clerkSyncFailedAt on a subsequent successful call after prior all-fail", async () => {
    // First call: all attempts fail → flag written
    mockUpdateUser.mockRejectedValue(new Error("Clerk down"));
    await syncClerkPlan(TEST_USER_ID, "pro", noDelay);

    vi.clearAllMocks();
    mockDbUpdate.mockResolvedValue(undefined);

    // Second call: succeeds → flag must be cleared
    mockUpdateUser.mockResolvedValueOnce({});
    await syncClerkPlan(TEST_USER_ID, "pro", noDelay);

    expect(mockDbUpdate).toHaveBeenCalledTimes(1);
    const [setArg] = mockDbUpdate.mock.calls[0];
    expect(setArg).toEqual({ clerkSyncFailedAt: null });
  });

  // ── _delayFn is called between retries ────────────────────────────────────────

  it("invokes the delay function between retry attempts", async () => {
    const mockDelay = vi.fn().mockResolvedValue(undefined);
    mockUpdateUser.mockRejectedValue(new Error("Clerk down"));

    await syncClerkPlan(TEST_USER_ID, "pro", mockDelay);

    // 3 attempts → 2 delays (between attempt 1→2 and 2→3)
    expect(mockDelay).toHaveBeenCalledTimes(2);
    // First delay: 500ms, second delay: 1000ms (exponential backoff)
    expect(mockDelay).toHaveBeenNthCalledWith(1, 500);
    expect(mockDelay).toHaveBeenNthCalledWith(2, 1000);
  });
});
