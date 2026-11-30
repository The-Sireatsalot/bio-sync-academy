/**
 * Tests for the daily mini-quiz score endpoints:
 *   POST /api/dashboard/mini-quiz/score  — upsert today's score
 *   GET  /api/dashboard/mini-quiz/history — last 7 days + avg7
 *
 * Suites:
 *   1. POST /api/dashboard/mini-quiz/score
 *      - saves a valid score and returns {ok, date, score, total}
 *      - rejects invalid inputs (non-integer score, score > total, total < 1, etc.)
 *      - returns 401 without auth
 *      - uses the server's date (never the client's)
 *   2. GET /api/dashboard/mini-quiz/history
 *      - returns up to 7 days of scores and computes avg7
 *      - returns {scores: [], avg7: null} when no history
 *      - returns 401 without auth
 *
 * All DB I/O and Clerk are mocked — no live credentials or network required.
 */

import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import request from "supertest";

// ─── Hoisted mutable mock state ───────────────────────────────────────────────

const { insertedRows, historyRows, makeCol } = vi.hoisted(() => ({
  /**
   * Captures rows passed to db.insert().values() for the score upsert tests.
   * Reset between tests in each it() block.
   */
  insertedRows: [] as Array<Record<string, unknown>>,

  /**
   * Controls what db.select().from().where().orderBy().limit() returns
   * for the history endpoint.
   */
  historyRows: [] as Array<{ date: string; score: number; total: number }>,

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
  getAuth: () => ({ userId: null }), // dev-token auth used instead
}));

vi.mock("@clerk/shared/keys", () => ({
  publishableKeyFromHost: () => "",
}));

vi.mock("@workspace/db", () => {
  /**
   * Minimal Drizzle chain builder for the select queries used by history endpoint.
   * Supports: .select({...}).from().where().orderBy().limit(n)
   */
  const makeSelectChain = () => ({
    from: (_table: unknown) => ({
      where: (_cond: unknown) => ({
        orderBy: (_col: unknown) => ({
          limit: (_n: number) => Promise.resolve([...historyRows]),
        }),
      }),
    }),
  });

  return {
    db: {
      select: (_shape?: unknown) => makeSelectChain(),
      insert: (_table: unknown) => ({
        values: (data: Record<string, unknown>) => ({
          onConflictDoUpdate: (_opts: unknown) => {
            insertedRows.push({ ...data });
            return Promise.resolve();
          },
        }),
      }),
    },
    pool: { connect: vi.fn() },
    // Schema column stubs used as drizzle-orm helper arguments
    miniQuizScores: {
      userId: makeCol("user_id"),
      date: makeCol("date"),
      score: makeCol("score"),
      total: makeCol("total"),
    },
    reviewItems: {
      userId: makeCol("user_id"),
    },
  };
});

// Extra practice router — not under test; avoid side-effects.
vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return {
    generateExtraPracticeForPathway: vi.fn().mockResolvedValue(undefined),
    default: Router(),
  };
});

// ─── App + dev-auth token ─────────────────────────────────────────────────────

import app from "../app";
import { createDevToken, type DevUser } from "../lib/devAuthTokens";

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

// ─── Suite 1: POST /api/dashboard/mini-quiz/score ─────────────────────────────

describe("Suite 1 — POST /api/dashboard/mini-quiz/score", () => {
  it("saves a valid score and returns ok response with server date", async () => {
    insertedRows.length = 0;

    const today = new Date().toISOString().slice(0, 10);
    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .set("Authorization", authHeader)
      .send({ score: 4, total: 5 });

    expect(res.status).toBe(200);
    const body = res.body as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.score).toBe(4);
    expect(body.total).toBe(5);
    // Date must be the server's today, not anything from the client
    expect(body.date).toBe(today);

    // DB insert must have been called with the correct fields
    expect(insertedRows.length).toBe(1);
    expect(insertedRows[0].score).toBe(4);
    expect(insertedRows[0].total).toBe(5);
    expect(insertedRows[0].userId).toBe(DEV_USER.id);
    expect(insertedRows[0].date).toBe(today);
  });

  it("accepts score=0 (all wrong) — valid edge case", async () => {
    insertedRows.length = 0;
    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .set("Authorization", authHeader)
      .send({ score: 0, total: 5 });

    expect(res.status).toBe(200);
    expect((res.body as Record<string, unknown>).ok).toBe(true);
  });

  it("accepts score=total (all correct) — valid edge case", async () => {
    insertedRows.length = 0;
    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .set("Authorization", authHeader)
      .send({ score: 5, total: 5 });

    expect(res.status).toBe(200);
    expect((res.body as Record<string, unknown>).ok).toBe(true);
  });

  it("ignores a client-provided date — always uses server today", async () => {
    insertedRows.length = 0;
    const today = new Date().toISOString().slice(0, 10);

    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .set("Authorization", authHeader)
      // Sends a deliberately different date — should be ignored
      .send({ score: 3, total: 5, date: "2020-01-01" });

    expect(res.status).toBe(200);
    expect((res.body as Record<string, unknown>).date).toBe(today);
    // The inserted row must also use today
    expect(insertedRows[0].date).toBe(today);
  });

  it("returns 400 when score > total", async () => {
    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .set("Authorization", authHeader)
      .send({ score: 6, total: 5 });

    expect(res.status).toBe(400);
    expect((res.body as Record<string, unknown>).error).toMatch(/score/i);
  });

  it("returns 400 for a negative score", async () => {
    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .set("Authorization", authHeader)
      .send({ score: -1, total: 5 });

    expect(res.status).toBe(400);
  });

  it("returns 400 for total < 1", async () => {
    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .set("Authorization", authHeader)
      .send({ score: 0, total: 0 });

    expect(res.status).toBe(400);
  });

  it("returns 400 for a non-integer score (float)", async () => {
    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .set("Authorization", authHeader)
      .send({ score: 2.5, total: 5 });

    expect(res.status).toBe(400);
  });

  it("returns 400 for a non-integer total (float)", async () => {
    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .set("Authorization", authHeader)
      .send({ score: 2, total: 5.5 });

    expect(res.status).toBe(400);
  });

  it("returns 400 when score is a string", async () => {
    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .set("Authorization", authHeader)
      .send({ score: "4", total: 5 });

    expect(res.status).toBe(400);
  });

  it("returns 401 without auth", async () => {
    const res = await request(app)
      .post("/api/dashboard/mini-quiz/score")
      .send({ score: 4, total: 5 });

    expect(res.status).toBe(401);
  });
});

// ─── Suite 2: GET /api/dashboard/mini-quiz/history ────────────────────────────

describe("Suite 2 — GET /api/dashboard/mini-quiz/history", () => {
  it("returns empty scores and null avg7 when no history exists", async () => {
    historyRows.length = 0;

    const res = await request(app)
      .get("/api/dashboard/mini-quiz/history")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    const body = res.body as { scores: unknown[]; avg7: unknown };
    expect(body.scores).toEqual([]);
    expect(body.avg7).toBeNull();
  });

  it("returns scores array and computes avg7 correctly", async () => {
    historyRows.length = 0;
    // 3 scores: 4/5 = 80%, 3/5 = 60%, 5/5 = 100% → avg = (80+60+100)/3 = 80%
    historyRows.push(
      { date: "2026-08-17", score: 4, total: 5 },
      { date: "2026-08-16", score: 3, total: 5 },
      { date: "2026-08-15", score: 5, total: 5 },
    );

    const res = await request(app)
      .get("/api/dashboard/mini-quiz/history")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    const body = res.body as { scores: Array<{ date: string; score: number; total: number }>; avg7: number | null };
    expect(body.scores).toHaveLength(3);
    expect(body.avg7).toBe(80);
  });

  it("avg7 rounds to the nearest integer", async () => {
    historyRows.length = 0;
    // 2/5 = 40%, 3/5 = 60% → avg = 50%
    historyRows.push(
      { date: "2026-08-17", score: 2, total: 5 },
      { date: "2026-08-16", score: 3, total: 5 },
    );

    const res = await request(app)
      .get("/api/dashboard/mini-quiz/history")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    const body = res.body as { avg7: number | null };
    expect(body.avg7).toBe(50);
  });

  it("returns 401 without auth", async () => {
    const res = await request(app).get("/api/dashboard/mini-quiz/history");
    expect(res.status).toBe(401);
  });
});

describe("Suite 3 — GET /api/dashboard/mini-quiz", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the same questions stable within a UTC day and changes the selection on the next day", async () => {
    vi.useFakeTimers({ now: new Date("2026-09-24T23:59:00.000Z"), toFake: ["Date"] });

    const first = await request(app)
      .get("/api/dashboard/mini-quiz")
      .set("Authorization", authHeader);
    const sameDay = await request(app)
      .get("/api/dashboard/mini-quiz")
      .set("Authorization", authHeader);

    expect(first.status).toBe(200);
    expect(first.body.date).toBe("2026-09-24");
    expect(sameDay.body).toEqual(first.body);

    vi.setSystemTime(new Date("2026-09-25T00:00:00.000Z"));
    const nextDay = await request(app)
      .get("/api/dashboard/mini-quiz")
      .set("Authorization", authHeader);

    expect(nextDay.status).toBe(200);
    expect(nextDay.body.date).toBe("2026-09-25");
    expect(nextDay.body.questions).not.toEqual(first.body.questions);
  });

  it("requires authentication for daily questions", async () => {
    const res = await request(app).get("/api/dashboard/mini-quiz");
    expect(res.status).toBe(401);
  });
});
