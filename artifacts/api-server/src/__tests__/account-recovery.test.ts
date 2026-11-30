import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({ pool: {} }));

import {
  buildAccountRecoveryReport,
  executeAccountRecovery,
  findIdentityMismatch,
} from "../lib/accountRecovery";

function makeDatabase(options?: {
  candidate?: Record<string, unknown>;
  canonical?: Record<string, unknown>;
  candidateIds?: string[];
  conflictCount?: number;
}) {
  const candidate = {
    id: "legacy-clerk-id",
    email: "crusius00@gmail.com",
    created_at: "2025-01-01T00:00:00.000Z",
    stripe_customer_id: null,
    stripe_subscription_id: null,
    linked_to: null,
    ...options?.candidate,
  };
  const canonical = {
    id: "current-clerk-id",
    email: "crusius00@gmail.com",
    stripe_customer_id: null,
    stripe_subscription_id: null,
    ...options?.canonical,
  };
  return {
    query: vi.fn(async (text: string) => {
      if (text.includes("CREATE TABLE IF NOT EXISTS")) return { rows: [], rowCount: 0 };
      if (text.includes("SELECT id, email FROM users")) {
        return {
          rows: [
            { id: "current-clerk-id", email: "crusius00@gmail.com" },
            { id: "legacy-clerk-id", email: "crusius00@gmail.com" },
          ],
          rowCount: 2,
        };
      }
      if (text.includes("SELECT id, email, stripe_customer_id")) return { rows: [canonical], rowCount: 1 };
      if (text.includes("SELECT u.id, u.email, u.created_at")) {
        return { rows: options?.candidateIds?.length === 0 ? [] : [candidate], rowCount: 1 };
      }
      if (text.includes("SELECT u.id") && text.includes("account_identity_links")) {
        return { rows: [{ id: "legacy-clerk-id" }], rowCount: 1 };
      }
      if (text.includes("SELECT count(*)")) {
        return { rows: [{ count: text.includes("pathway_step_progress legacy") ? (options?.conflictCount ?? 0) : 3 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }),
  };
}

describe("account identity recovery", () => {
  it("reports same-email legacy IDs and row inventory without mutating", async () => {
    const database = makeDatabase({ candidateIds: ["legacy-clerk-id"] });
    const report = await buildAccountRecoveryReport(
      "current-clerk-id",
      "CRUSIUS00@GMAIL.COM",
      database,
    );

    expect(report.verifiedEmail).toBe("crusius00@gmail.com");
    expect(report.candidates[0].userId).toBe("legacy-clerk-id");
    expect(report.candidates[0].rowCounts.pathways).toBe(3);
    expect(database.query).not.toHaveBeenCalledWith(
      expect.stringMatching(/UPDATE|DELETE|INSERT INTO/),
      expect.anything(),
    );
  });

  it("marks billing identity conflicts as unsafe before confirmation", async () => {
    const database = makeDatabase({
      candidateIds: ["legacy-clerk-id"],
      canonical: { stripe_customer_id: "cus_current" },
      candidate: { stripe_customer_id: "cus_other" },
    });
    const report = await buildAccountRecoveryReport(
      "current-clerk-id",
      "crusius00@gmail.com",
      database,
    );

    expect(report.safeToRecover).toBe(false);
    expect(report.conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: "users", candidateUserId: "legacy-clerk-id" }),
    ]));
    await expect(executeAccountRecovery(report, database as never)).rejects.toThrow(
      /unresolved identity or billing conflict/,
    );
  });

  it("exposes a controlled mismatch for verified-email login reconciliation", async () => {
    const database = makeDatabase();
    await expect(findIdentityMismatch("current-clerk-id", "crusius00@gmail.com", database)).resolves.toEqual({
      status: "recovery_required",
      candidateUserIds: ["legacy-clerk-id"],
      candidateCount: 1,
    });
  });

  it("does not infer identity from an empty or unverified email", async () => {
    const database = makeDatabase();
    await expect(findIdentityMismatch("current-clerk-id", "", database)).resolves.toBeNull();
    expect(database.query).not.toHaveBeenCalled();
  });

  it("rolls back every ownership change when a transaction step fails", async () => {
    const calls: string[] = [];
    const client = {
      query: vi.fn(async (text: string) => {
        calls.push(text);
        if (text.includes("SELECT id, email FROM users")) {
          return {
            rows: [
              { id: "current-clerk-id", email: "crusius00@gmail.com" },
              { id: "legacy-clerk-id", email: "crusius00@gmail.com" },
            ],
            rowCount: 2,
          };
        }
        if (text.includes("SELECT id, stripe_customer_id")) {
          return {
            rows: [
              { id: "current-clerk-id", stripe_customer_id: null, stripe_subscription_id: null },
              { id: "legacy-clerk-id", stripe_customer_id: null, stripe_subscription_id: null },
            ],
            rowCount: 2,
          };
        }
        if (text.startsWith("UPDATE users")) throw new Error("simulated write failure");
        return { rows: [], rowCount: 0 };
      }),
      release: vi.fn(),
    };
    const databasePool = { connect: vi.fn(async () => client) };
    const report = {
      version: 1 as const,
      environmentOrigin: "test" as const,
      canonicalUserId: "current-clerk-id",
      verifiedEmail: "crusius00@gmail.com",
      generatedAt: new Date().toISOString(),
      candidates: [{
        userId: "legacy-clerk-id",
        email: "crusius00@gmail.com",
        createdAt: null,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        rowCounts: {},
        linkedTo: null,
      }],
      conflicts: [],
      safeToRecover: true,
      rules: { canonicalWins: [], additive: [], billing: "" },
    };

    await expect(executeAccountRecovery(report, databasePool as never)).rejects.toThrow("simulated write failure");
    expect(calls[0]).toBe("BEGIN");
    expect(calls).toContain("ROLLBACK");
    expect(client.release).toHaveBeenCalledOnce();
  });
});