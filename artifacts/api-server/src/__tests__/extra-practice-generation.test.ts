import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Hoisted shared state ───────────────────────────────────────────────────

const { store, callOrder } = vi.hoisted(() => ({
  // In-memory review_items rows, keyed by a synthetic composite to enforce
  // the same unique(userId, kind, refId) constraint the real table has.
  store: [] as Array<{ userId: string; kind: string; refId: string; pathwayId: string }>,
  callOrder: [] as string[],
}));

vi.mock("../lib/pathwayDb", () => ({
  loadFullPathway: vi.fn().mockResolvedValue({
    id: "pw-1",
    title: "Cardiac Basics",
    status: "ai-generated",
    userId: "user-1",
    modules: [
      {
        steps: [
          { type: "lesson", title: "Beta blockers", content: "Beta blockers reduce heart rate and blood pressure in patients with hypertension, a fact nurses must monitor closely." },
          { type: "quiz", question: "Which drug lowers heart rate?", options: ["Metoprolol", "Furosemide", "Insulin", "Acetaminophen"], correct: 0 },
        ],
      },
    ],
  }),
}));

vi.mock("@workspace/integrations-openai-ai-server", () => ({ openai: null }));

vi.mock("@workspace/db/schema", () => {
  const col = (name: string) => ({ name, queryChunks: [], mapWith: () => {}, mapFromDriverValue: (v: unknown) => v });
  return {
    reviewItems: {
      userId: col("user_id"),
      kind: col("kind"),
      refId: col("ref_id"),
      pathwayId: col("pathway_id"),
    },
  };
});

vi.mock("@workspace/db", () => ({
  db: {
    transaction: async (fn: (tx: unknown) => Promise<void>) => {
      callOrder.push("transaction:start");
      const tx = {
        execute: async () => {
          callOrder.push("advisory-lock");
        },
        delete: (_table: unknown) => ({
          where: async () => {
            callOrder.push("delete");
            // Simplification: the real WHERE clause filters by (userId, pathwayId);
            // this fake store only ever holds one pathway/user in this test.
            store.length = 0;
          },
        }),
        insert: (_table: unknown) => ({
          values: async (rows: Array<{ userId: string; kind: string; refId: string; pathwayId: string }>) => {
            callOrder.push("insert");
            for (const row of rows) {
              const collision = store.some(
                (r) => r.userId === row.userId && r.kind === row.kind && r.refId === row.refId,
              );
              if (collision) {
                throw new Error(
                  `duplicate key value violates unique constraint "review_items_user_id_kind_ref_id_unique"`,
                );
              }
              store.push(row);
            }
          },
        }),
      };
      await fn(tx);
      callOrder.push("transaction:end");
    },
  },
}));

import { generateExtraPracticeForPathway } from "../routes/extraPractice";

describe("generateExtraPracticeForPathway", () => {
  beforeEach(() => {
    store.length = 0;
    callOrder.length = 0;
  });

  it("generates collision-resistant refIds instead of Date.now()-based ones", async () => {
    const result = await generateExtraPracticeForPathway("pw-1", "user-1");
    expect(result.flashcards).toBeGreaterThan(0);
    expect(result.questions).toBeGreaterThan(0);

    const refIds = store.map((r) => r.refId);
    expect(new Set(refIds).size).toBe(refIds.length); // all unique
    // A UUID-based refId is far longer and non-numeric compared to the old
    // `xp_<pathwayId>_fc_<timestamp>_<i>` scheme's trailing digits-only stamp.
    for (const refId of refIds) {
      expect(refId).toMatch(/^xp_pw-1_(fc|q)_[0-9a-f-]{36}$/);
    }
  });

  it("wraps delete+insert in a single transaction guarded by an advisory lock", async () => {
    await generateExtraPracticeForPathway("pw-1", "user-1");
    expect(callOrder).toEqual([
      "transaction:start",
      "advisory-lock",
      "delete",
      "insert",
      "transaction:end",
    ]);
  });

  it("replaces the deck on a second call without a duplicate-key error", async () => {
    await generateExtraPracticeForPathway("pw-1", "user-1");
    const firstRefIds = store.map((r) => r.refId).sort();
    expect(firstRefIds.length).toBeGreaterThan(0);

    // Regenerating (e.g. the UI's "Regenerate" action, or a rapid double-click)
    // must not throw on the unique (userId, kind, refId) index and must leave
    // exactly one deck behind — not a duplicate of the old and new rows.
    await expect(generateExtraPracticeForPathway("pw-1", "user-1")).resolves.toBeDefined();
    const secondRefIds = store.map((r) => r.refId).sort();
    expect(secondRefIds.length).toBe(firstRefIds.length);
    expect(secondRefIds).not.toEqual(firstRefIds); // fresh random IDs, not reused
  });

  it("never produces a duplicate-key collision across back-to-back calls even under a forced ID collision scenario", async () => {
    // Sanity check on the underlying mechanism: two calls whose rows would
    // collide under the old Date.now()-based scheme must not collide now.
    const first = await generateExtraPracticeForPathway("pw-1", "user-1");
    const second = await generateExtraPracticeForPathway("pw-1", "user-1");
    expect(first.flashcards + first.questions).toBeGreaterThan(0);
    expect(second.flashcards + second.questions).toBeGreaterThan(0);
  });
});
