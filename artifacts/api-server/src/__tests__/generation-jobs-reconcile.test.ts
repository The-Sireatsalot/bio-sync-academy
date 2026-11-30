import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Hoisted shared state ───────────────────────────────────────────────────

const { newlyOrphanedRows, pendingRefundRows, confirmUpdateCalls } = vi.hoisted(() => ({
  // Rows returned by the first UPDATE...RETURNING (jobs transitioned to "error" this run).
  newlyOrphanedRows: [] as Array<{ id: string }>,
  // Rows returned by the SELECT for status='error' AND refunded=false — this
  // includes both this run's newly-orphaned jobs AND any left over from a
  // previous startup whose refund attempt failed.
  pendingRefundRows: [] as Array<{ id: string; userId: string; creditsCharged: number }>,
  // Records every per-row "mark refunded" UPDATE so tests can assert it only
  // fires after a successful refund call.
  confirmUpdateCalls: [] as string[],
}));

vi.mock("@workspace/db", () => {
  const col = (name: string) => ({ name, queryChunks: [], mapWith: () => {}, mapFromDriverValue: (v: unknown) => v });
  return {
    db: {
      update: (_table: unknown) => ({
        set: (patch: Record<string, unknown>) => ({
          where: (_cond: unknown) => ({
            // Only the initial "mark non-terminal jobs as error" UPDATE calls
            // .returning(); the per-row "mark refunded" confirm UPDATE does not.
            returning: async (_shape: unknown) => newlyOrphanedRows,
            then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
              if ("refunded" in patch) confirmUpdateCalls.push("confirm");
              return Promise.resolve(undefined).then(resolve, reject);
            },
          }),
        }),
      }),
      select: (_shape: unknown) => ({
        from: (_table: unknown) => ({
          where: (_cond: unknown) => Promise.resolve(pendingRefundRows),
        }),
      }),
    },
    pathwayGenerationsTable: {
      id: col("id"),
      userId: col("user_id"),
      status: col("status"),
      refunded: col("refunded"),
      creditsCharged: col("credits_charged"),
    },
  };
});

import { reconcileOrphanedGenerationJobs } from "../lib/generationJobs";

describe("reconcileOrphanedGenerationJobs", () => {
  beforeEach(() => {
    newlyOrphanedRows.length = 0;
    pendingRefundRows.length = 0;
    confirmUpdateCalls.length = 0;
  });

  it("refunds every pending job exactly once and confirms only after success", async () => {
    newlyOrphanedRows.push({ id: "gen-1" }, { id: "gen-2" });
    pendingRefundRows.push(
      { id: "gen-1", userId: "user-a", creditsCharged: 30 },
      { id: "gen-2", userId: "user-b", creditsCharged: 30 },
    );
    const refund = vi.fn().mockResolvedValue(undefined);

    const count = await reconcileOrphanedGenerationJobs(refund);

    expect(count).toBe(2);
    expect(refund).toHaveBeenCalledTimes(2);
    expect(refund).toHaveBeenCalledWith("user-a", 30, "gen-1");
    expect(refund).toHaveBeenCalledWith("user-b", 30, "gen-2");
    expect(confirmUpdateCalls).toHaveLength(2);
  });

  it("skips refunding jobs that were never charged credits, without confirming them", async () => {
    pendingRefundRows.push({ id: "gen-3", userId: "user-c", creditsCharged: 0 });
    const refund = vi.fn().mockResolvedValue(undefined);

    const count = await reconcileOrphanedGenerationJobs(refund);

    expect(refund).not.toHaveBeenCalled();
    expect(confirmUpdateCalls).toHaveLength(0);
    expect(count).toBe(0);
  });

  it("leaves a job retryable (does not confirm refunded) when the refund call fails", async () => {
    pendingRefundRows.push({ id: "gen-4", userId: "user-d", creditsCharged: 30 });
    const refund = vi.fn().mockRejectedValue(new Error("credits service down"));

    const count = await reconcileOrphanedGenerationJobs(refund);

    expect(refund).toHaveBeenCalledTimes(1);
    // The failed refund must NOT be confirmed — the row stays refunded=false
    // in the real table so the next startup retries it again.
    expect(confirmUpdateCalls).toHaveLength(0);
    expect(count).toBe(0);
  });

  it("retries a refund left over from a previous startup even with no newly-orphaned jobs this run", async () => {
    // No rows in newlyOrphanedRows this run, but a prior job is still
    // status='error' && refunded=false (its refund failed last time).
    pendingRefundRows.push({ id: "gen-5", userId: "user-e", creditsCharged: 30 });
    const refund = vi.fn().mockResolvedValue(undefined);

    const count = await reconcileOrphanedGenerationJobs(refund);

    expect(refund).toHaveBeenCalledWith("user-e", 30, "gen-5");
    expect(count).toBe(1);
  });

  it("is a no-op when there is nothing pending", async () => {
    const refund = vi.fn().mockResolvedValue(undefined);
    const count = await reconcileOrphanedGenerationJobs(refund);
    expect(count).toBe(0);
    expect(refund).not.toHaveBeenCalled();
  });
});
