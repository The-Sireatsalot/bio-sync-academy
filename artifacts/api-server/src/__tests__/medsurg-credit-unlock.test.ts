import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const { state, connectSpy, executeSpy, ensureCreditsSpy } = vi.hoisted(() => ({
  state: {
    userId: "user_medsurg_credit_fixture",
    balances: new Map<string, { free: number; paid: number }>(),
    entitlements: new Set<string>(),
    ledger: [] as Array<{ userId: string; amount: number; action: string; reason: string }>,
    lockTail: Promise.resolve(),
  },
  connectSpy: vi.fn(),
  executeSpy: vi.fn(),
  ensureCreditsSpy: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../lib/auth", () => ({
  getAuthUserId: () => state.userId,
}));

vi.mock("@workspace/db", () => ({
  db: { execute: executeSpy },
  pool: { connect: connectSpy },
}));

vi.mock("../lib/credits", () => ({
  ensureUserCredits: ensureCreditsSpy,
  getBalance: vi.fn(),
  transferCredits: vi.fn(),
  getTransactionHistory: vi.fn(),
  deductCredits: vi.fn(),
  FREE_MONTHLY_ALLOTMENT: 45,
}));

vi.mock("../stripe/storage", () => ({ storage: {} }));
vi.mock("../lib/tierLimits", () => ({ getPlanName: vi.fn().mockResolvedValue("Free") }));
vi.mock("@clerk/express", () => ({
  getAuth: vi.fn(),
  clerkClient: { users: { getUserList: vi.fn() } },
}));

import creditsRouter from "../routes/credits";

const app = express();
app.use(express.json());
app.use(creditsRouter);

const TEST_USER_ID = "user_medsurg_credit_fixture";
const newFeatureKeys = [
  "medsurg-explanation-ms-q7",
  "medsurg-explanation-ms-q8",
  "medsurg-explanation-ms-q9",
  "medsurg-explanation-ms-q10",
];
const existingFeatureKeys = [
  "medsurg-explanation-ms-q1",
  "medsurg-explanation-ms-q2",
  "medsurg-explanation-ms-q3",
  "medsurg-explanation-ms-q4",
  "medsurg-explanation-ms-q5",
  "medsurg-explanation-ms-q6",
];

function entitlementKey(userId: string, featureKey: string) {
  return `${userId}::${featureKey}`;
}

async function acquireUserLock() {
  const previous = state.lockTail;
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  state.lockTail = previous.then(() => next);
  await previous;
  return release;
}

function createTransactionClient() {
  let releaseLock: (() => void) | undefined;
  let pendingEntitlement: string | undefined;
  let pendingBalance: { userId: string; free: number; paid: number } | undefined;
  let pendingLedger:
    | { userId: string; amount: number; action: string; reason: string }
    | undefined;

  const finish = () => {
    releaseLock?.();
    releaseLock = undefined;
  };

  return {
    async query(queryText: string, values: unknown[] = []) {
      if (queryText === "BEGIN") return { rows: [] };

      if (queryText.includes("SELECT free_balance")) {
        releaseLock = await acquireUserLock();
        const userId = String(values[0] ?? TEST_USER_ID);
        const balance = state.balances.get(userId) ?? { free: 0, paid: 0 };
        return {
          rows: [{ free_balance: balance.free, paid_balance: balance.paid }],
        };
      }

      if (queryText.includes("INSERT INTO feature_entitlements")) {
        const [userIdValue, featureKeyValue] = values;
        const key = entitlementKey(String(userIdValue), String(featureKeyValue));
        if (state.entitlements.has(key)) return { rows: [] };
        pendingEntitlement = key;
        return { rows: [{ id: "fixture-entitlement" }] };
      }

      if (queryText.includes("UPDATE user_credits")) {
        const [freeDeduct, paidDeduct, userIdValue] = values;
        const userId = String(userIdValue);
        const balance = state.balances.get(userId) ?? { free: 0, paid: 0 };
        pendingBalance = {
          userId,
          free: balance.free - Number(freeDeduct),
          paid: balance.paid - Number(paidDeduct),
        };
        return { rows: [] };
      }

      if (queryText.includes("INSERT INTO credit_transactions")) {
        const [userIdValue, amountValue, metadataValue] = values;
        const metadata = JSON.parse(String(metadataValue)) as { reason: string };
        pendingLedger = {
          userId: String(userIdValue),
          amount: Number(amountValue),
          action: "feature_unlock",
          reason: metadata.reason,
        };
        return { rows: [] };
      }

      if (queryText === "COMMIT") {
        if (pendingEntitlement) state.entitlements.add(pendingEntitlement);
        if (pendingBalance) {
          state.balances.set(pendingBalance.userId, {
            free: pendingBalance.free,
            paid: pendingBalance.paid,
          });
        }
        if (pendingLedger) state.ledger.push(pendingLedger);
        finish();
        return { rows: [] };
      }

      if (queryText === "ROLLBACK") {
        finish();
        return { rows: [] };
      }

      throw new Error(`Unexpected fixture SQL: ${queryText}`);
    },
    release: vi.fn(finish),
  };
}

beforeEach(() => {
  state.userId = TEST_USER_ID;
  state.balances.clear();
  state.entitlements.clear();
  state.ledger.length = 0;
  state.lockTail = Promise.resolve();
  ensureCreditsSpy.mockClear();
  connectSpy.mockReset();
  connectSpy.mockImplementation(async () => createTransactionClient());
  executeSpy.mockReset();
  executeSpy.mockImplementation(async () => ({
    rows: state.entitlements.size > 0 ? [{ id: "fixture-entitlement" }] : [],
  }));
});

describe("Med-Surg rationale credit unlocks", () => {
  it.each(newFeatureKeys)(
    "%s unlock deducts exactly one credit and returns its server rationale",
    async (featureKey) => {
      state.balances.set(TEST_USER_ID, { free: 1, paid: 0 });

      const response = await request(app)
        .post("/credits/consume")
        .send({ reason: featureKey });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        ok: true,
        alreadyOwned: false,
        newFreeBalance: 0,
        newPaidBalance: 0,
      });
      expect(state.balances.get(TEST_USER_ID)).toEqual({ free: 0, paid: 0 });
      expect(state.ledger).toEqual([
        {
          userId: TEST_USER_ID,
          amount: -1,
          action: "feature_unlock",
          reason: featureKey,
        },
      ]);

      const rationaleResponse = await request(app).get(
        `/credits/rationale/${encodeURIComponent(featureKey)}`,
      );
      expect(rationaleResponse.status).toBe(200);
      expect(rationaleResponse.body.rationale).toBeTruthy();
    },
  );

  it("charges once when two concurrent unlock requests target the same new rationale", async () => {
    const featureKey = newFeatureKeys[0];
    state.balances.set(TEST_USER_ID, { free: 2, paid: 0 });

    const responses = await Promise.all([
      request(app).post("/credits/consume").send({ reason: featureKey }),
      request(app).post("/credits/consume").send({ reason: featureKey }),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(responses.map((response) => response.body.alreadyOwned).sort()).toEqual([
      false,
      true,
    ]);
    expect(state.balances.get(TEST_USER_ID)).toEqual({ free: 1, paid: 0 });
    expect(state.ledger).toHaveLength(1);
    expect(state.entitlements.has(entitlementKey(TEST_USER_ID, featureKey))).toBe(true);
  });

  it("returns the existing insufficient-credit response without charging or retaining an entitlement", async () => {
    const featureKey = newFeatureKeys[1];
    state.balances.set(TEST_USER_ID, { free: 0, paid: 0 });

    const response = await request(app)
      .post("/credits/consume")
      .send({ reason: featureKey });

    expect(response.status).toBe(402);
    expect(response.body).toEqual({
      error: "Insufficient credits",
      creditsNeeded: 1,
      creditsAvailable: 0,
    });
    expect(state.balances.get(TEST_USER_ID)).toEqual({ free: 0, paid: 0 });
    expect(state.ledger).toHaveLength(0);
    expect(state.entitlements.has(entitlementKey(TEST_USER_ID, featureKey))).toBe(false);
  });

  it("preserves the existing six Med-Surg rationales, one-credit costs, and idempotent unlocks", async () => {
    state.balances.set(TEST_USER_ID, { free: existingFeatureKeys.length, paid: 0 });

    for (const featureKey of existingFeatureKeys) {
      const firstUnlock = await request(app)
        .post("/credits/consume")
        .send({ reason: featureKey });
      expect(firstUnlock.status).toBe(200);
      expect(firstUnlock.body.alreadyOwned).toBe(false);

      const rationale = await request(app).get(
        `/credits/rationale/${encodeURIComponent(featureKey)}`,
      );
      expect(rationale.status).toBe(200);
      expect(rationale.body.rationale).toBeTruthy();

      const repeatUnlock = await request(app)
        .post("/credits/consume")
        .send({ reason: featureKey });
      expect(repeatUnlock.status).toBe(200);
      expect(repeatUnlock.body.alreadyOwned).toBe(true);
    }

    expect(state.balances.get(TEST_USER_ID)).toEqual({ free: 0, paid: 0 });
    expect(state.ledger).toHaveLength(existingFeatureKeys.length);
    expect(state.ledger.map((entry) => entry.amount)).toEqual(
      existingFeatureKeys.map(() => -1),
    );
    expect(state.ledger.map((entry) => entry.reason)).toEqual(existingFeatureKeys);
  });
});
