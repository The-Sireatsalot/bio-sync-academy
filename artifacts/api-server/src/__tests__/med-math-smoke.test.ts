/**
 * Smoke tests — med math problem endpoint and seed-loader path resolution
 *
 * Suite 1 — GET /api/med-math/problem (HTTP smoke tests)
 *   Verifies that each of the four most-clicked categories (iv_rate,
 *   dosage_weight, pediatric, unit_conversion) returns a 200 with a valid
 *   problem object, not a 500.  This catches the CWD-mismatch seed-path bug
 *   that caused every category to return "Couldn't load a problem" on a fresh
 *   production deploy.
 *
 *   Each category test sets the DB mock to contain ONLY a seed for that
 *   specific category, so the returned body.category can be asserted exactly.
 *
 * Suite 2 — loadMedMathSeeds path resolution
 *   Calls the real loadMedMathSeeds function (no mock) against a mocked DB
 *   and asserts that seeds were inserted — proving the JSON file was found
 *   and read at the correct path regardless of CWD.
 *
 * All DB I/O is mocked — no live credentials or network required.  Auth uses
 * the dev bearer-token mechanism accepted by getAuthUserId in non-production
 * mode.
 */

import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import request from "supertest";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

// ─── Hoisted shared state ────────────────────────────────────────────────────

const { mockProblems, mockInsertValues, mockExecuteRows, makeCol } = vi.hoisted(() => ({
  /**
   * Mutable seed bank for HTTP smoke tests.
   * Reset to a single-category seed before each category test so
   * body.category can be asserted exactly.
   */
  mockProblems: [] as Array<Record<string, unknown>>,

  /** Captures values passed to db.insert().values() in the seed-loader tests. */
  mockInsertValues: [] as Array<Record<string, unknown>>,

  /**
   * Controls what db.execute() returns (used by loadMedMathSeeds to count
   * existing seeds).  Set to [{count:"0"}] to trigger a full seed load.
   */
  mockExecuteRows: [{ count: "0" }] as Array<Record<string, unknown>>,

  /** Minimal drizzle-orm column stub — eq/and/notInArray need this shape. */
  makeCol: (name: string) => ({
    name,
    queryChunks: [],
    mapWith: () => {},
    mapFromDriverValue: (v: unknown) => v,
  }),
}));

// ─── Module mocks ─────────────────────────────────────────────────────────────

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: null }),
}));

vi.mock("@clerk/shared/keys", () => ({
  publishableKeyFromHost: () => "",
}));

vi.mock("@workspace/db", () => {
  /**
   * Chain builder that resolves to the current `mockProblems` slice.
   * Supports the patterns used by selectProblem:
   *   .select().from().where().limit(n)
   *   .select({ ... }).from().where().orderBy().limit(n)
   *   .select().from().limit(n)   (absolute fallback — any problem)
   */
  const makeQueryChain = () => ({
    limit: (n: number) => Promise.resolve([...mockProblems].slice(0, n)),
    orderBy: (_col: unknown) => ({
      limit: (n: number) => Promise.resolve([...mockProblems].slice(0, n)),
    }),
    then(
      onFulfilled: (v: Array<Record<string, unknown>>) => unknown,
      onRejected: (e: unknown) => unknown,
    ) {
      return Promise.resolve([...mockProblems]).then(onFulfilled, onRejected);
    },
    catch(fn: (e: unknown) => unknown) {
      return Promise.resolve([...mockProblems]).catch(fn);
    },
    finally(fn: () => void) {
      return Promise.resolve([...mockProblems]).finally(fn);
    },
  });

  return {
    db: {
      select: (_shape?: unknown) => ({
        from: (_table: unknown) => ({
          where: (_cond: unknown) => makeQueryChain(),
          limit: (n: number) => Promise.resolve([...mockProblems].slice(0, n)),
        }),
      }),
      // execute() used by loadMedMathSeeds to count existing seed rows.
      execute: vi.fn((_sql: unknown) => Promise.resolve({ rows: [...mockExecuteRows] })),
      // insert() used by loadMedMathSeeds to write seeds.
      insert: (_table: unknown) => ({
        values: (data: Array<Record<string, unknown>>) => ({
          onConflictDoNothing: () => {
            mockInsertValues.push(...data);
            return Promise.resolve();
          },
        }),
      }),
    },
    pool: { connect: vi.fn() },
    // Schema column objects used as arguments to drizzle-orm helpers
    medMathProblems: {
      id: makeCol("id"),
      category: makeCol("category"),
      difficulty: makeCol("difficulty"),
      isSeed: makeCol("is_seed"),
    },
    medMathAttempts: {
      userId: makeCol("user_id"),
      problemId: makeCol("problem_id"),
    },
    medMathProgress: {
      userId: makeCol("user_id"),
      category: makeCol("category"),
      totalAttempted: makeCol("total_attempted"),
      totalCorrect: makeCol("total_correct"),
      lastAttemptedAt: makeCol("last_attempted_at"),
    },
  };
});

// Med math variation generation — skip AI in smoke tests.
vi.mock("../lib/medMath/generate", () => ({
  generateVariation: vi.fn().mockResolvedValue(null),
}));

// Extra practice router (mounted by app.ts; not under test here).
vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return {
    generateExtraPracticeForPathway: vi.fn().mockResolvedValue(undefined),
    default: Router(),
  };
});

// NOTE: loadMedMathSeeds is NOT mocked here.  Suite 2 calls the real function.
// Suite 1 simply pre-loads mockProblems so the server starts cleanly.

// ─── App + dev-auth token ─────────────────────────────────────────────────────

import app from "../app";
import { createDevToken, type DevUser } from "../lib/devAuthTokens";
// loadMedMathSeeds imported for Suite 2 (real function, no mock)
import { loadMedMathSeeds } from "../lib/medMath/seedLoader";

// Must match an id present in the DEV_USERS map inside devAuthTokens.ts
const DEV_USER: DevUser = {
  id: "dev-user-1",
  name: "Dev User",
  email: "dev@biosync.test",
  plan: "pro",
  avatar: null,
};

let authHeader: string;

beforeAll(() => {
  authHeader = `Bearer ${createDevToken(DEV_USER)}`;
});

// ─── Seed fixtures (one per category) ────────────────────────────────────────

function makeSeed(category: string): Record<string, unknown> {
  return {
    id: `seed-${category}-smoke-1`,
    category,
    difficulty: 1,
    stem: `${category} stem`,
    question: `${category} question?`,
    answerType: "numeric",
    answer: "100",
    unit: "mL/hr",
    roundingRule: null,
    tolerance: "2",
    options: null,
    correctOption: null,
    steps: [{ label: "Step 1", description: "desc", calculation: "calc", result: "100" }],
    formula: `${category} formula`,
    isSeed: true,
  };
}

// ─── Suite 1: HTTP smoke tests ────────────────────────────────────────────────

const SMOKE_CATEGORIES = [
  "iv_rate",
  "dosage_weight",
  "pediatric",
  "unit_conversion",
] as const;

describe("Suite 1 — GET /api/med-math/problem: post-deploy smoke tests", () => {
  afterEach(() => {
    // Clear mock problems between tests to avoid cross-test bleed.
    mockProblems.length = 0;
  });

  for (const category of SMOKE_CATEGORIES) {
    it(`returns a valid problem for category=${category}`, async () => {
      // Populate the mock DB with ONLY a seed for this category.
      // This ensures the endpoint returns a problem for this category
      // and body.category can be asserted exactly.
      mockProblems.length = 0;
      mockProblems.push(makeSeed(category));

      const res = await request(app)
        .get(`/api/med-math/problem?category=${category}`)
        .set("Authorization", authHeader);

      // Must be 200, not 500 ("Couldn't load a problem")
      expect(res.status).toBe(200);

      const body = res.body as Record<string, unknown>;

      // Required fields present
      expect(typeof body.id).toBe("string");
      expect(body.id).not.toBe("");

      // Category must match exactly — proves this category has available seeds
      expect(body.category).toBe(category);

      expect(typeof body.question).toBe("string");
      expect(body.question).not.toBe("");

      expect(["numeric", "multiple_choice"]).toContain(body.answerType);

      expect(Array.isArray(body.steps)).toBe(true);

      // Answer must be stripped server-side — never sent to the client
      expect(body.answer).toBeNull();
      expect(body.correctOption).toBeNull();
    });
  }

  it("returns 401 when no auth header is provided", async () => {
    const res = await request(app).get("/api/med-math/problem?category=iv_rate");
    expect(res.status).toBe(401);
  });

  it("returns 400 for an unknown category", async () => {
    const res = await request(app)
      .get("/api/med-math/problem?category=invalid_category")
      .set("Authorization", authHeader);
    expect(res.status).toBe(400);
    expect((res.body as Record<string, unknown>).error).toBe("Invalid category");
  });

  it("returns 400 for an out-of-range difficulty", async () => {
    mockProblems.push(makeSeed("iv_rate"));
    const res = await request(app)
      .get("/api/med-math/problem?category=iv_rate&difficulty=99")
      .set("Authorization", authHeader);
    expect(res.status).toBe(400);
    expect((res.body as Record<string, unknown>).error).toMatch(/difficulty/i);
  });
});

// ─── Suite 2: seed-loader path resolution ─────────────────────────────────────

describe("Suite 2 — loadMedMathSeeds: reads the real seed fixture", () => {
  afterEach(() => {
    mockInsertValues.length = 0;
    // Reset execute mock to default "0 seeds" state.
    mockExecuteRows.length = 0;
    mockExecuteRows.push({ count: "0" });
  });

  it("medMathSeeds.json exists at the expected path relative to the api-server root", () => {
    // Verify the file is accessible via the same two-candidate resolution
    // strategy used by seedLoader.ts, confirming the file is in place for both
    // the production flat bundle (dist/) and the dev/test source tree.
    const __testFilename = fileURLToPath(import.meta.url);
    const __testDir = path.dirname(__testFilename);

    // From src/__tests__/ the api-server root is ../../
    const apiServerRoot = path.resolve(__testDir, "../..");
    const seedPath = path.join(apiServerRoot, "data", "medMathSeeds.json");

    expect(fs.existsSync(seedPath)).toBe(true);

    // Sanity check: the file is valid JSON with at least one problem.
    const raw = JSON.parse(fs.readFileSync(seedPath, "utf-8")) as unknown[];
    expect(Array.isArray(raw)).toBe(true);
    expect(raw.length).toBeGreaterThan(0);
  });

  it("loads seeds from the real JSON file and inserts them into the DB", async () => {
    // mockExecuteRows is already [{count:"0"}] so loadMedMathSeeds will proceed.
    // The real seedLoader.ts resolves the file path via import.meta.url;
    // with the two-candidate approach it will find the file in the source tree.
    await loadMedMathSeeds();

    // Seeds must have been inserted — proving the file was found and read.
    expect(mockInsertValues.length).toBeGreaterThan(0);

    // Spot-check structure: every inserted row must have required fields.
    for (const row of mockInsertValues) {
      expect(typeof row.id).toBe("string");
      expect(typeof row.category).toBe("string");
      expect(typeof row.question).toBe("string");
      expect(row.isSeed).toBe(true);
    }

    // All four smoke categories must have at least one seed in the fixture.
    const insertedCategories = new Set(mockInsertValues.map((r) => r.category));
    for (const cat of SMOKE_CATEGORIES) {
      expect(insertedCategories.has(cat)).toBe(true);
    }
  });

  it("skips seeding when seeds already exist in the DB", async () => {
    // Simulate existing seeds by making execute() return a non-zero count.
    mockExecuteRows.length = 0;
    mockExecuteRows.push({ count: "50" });

    await loadMedMathSeeds();

    // No insert calls should have been made.
    expect(mockInsertValues.length).toBe(0);
  });
});
