/**
 * Failure-injection tests for the pathway-generation request path.
 *
 * These target the three restart/crash-safety gaps a completion review
 * flagged: a lost job row when credit deduction fails, a lost refund when
 * the job row can't be created, and — the most dangerous one — refunding a
 * student who already received a successfully-persisted pathway because a
 * later, non-critical bookkeeping call happened to throw.
 */

import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import request from "supertest";

const { insertPathwaySpy, jobRows } = vi.hoisted(() => ({
  insertPathwaySpy: vi.fn().mockResolvedValue(undefined),
  jobRows: new Map<string, Record<string, unknown>>(),
}));

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: null }),
}));

vi.mock("@clerk/shared/keys", () => ({
  publishableKeyFromHost: () => "",
}));

// No file-based generation in these tests — only the `prompt` path is used,
// so the `files` table never needs to be queried. Still needs a harmless stub
// so importing @workspace/db doesn't throw.
vi.mock("@workspace/db", () => {
  const col = (name: string) => ({ name, queryChunks: [], mapWith: () => {}, mapFromDriverValue: (v: unknown) => v });
  return {
    db: {
      select: () => ({ from: () => ({ where: () => Promise.resolve([]) }) }),
    },
    files: { id: col("id"), name: col("name"), textContent: col("text_content"), userId: col("user_id") },
  };
});

vi.mock("../lib/pathwayDb", () => ({
  insertPathway: insertPathwaySpy,
  appendModules: vi.fn().mockResolvedValue(undefined),
  loadFullPathway: vi.fn().mockResolvedValue(null),
}));

vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return {
    generateExtraPracticeForPathway: vi.fn().mockResolvedValue(undefined),
    default: Router(),
  };
});

vi.mock("@workspace/integrations-openai-ai-server", () => ({
  openai: null,
}));

// Controllable job-persistence mock: each test configures the specific
// failure it wants via the exported vi.fn()s.
vi.mock("../lib/generationJobs", () => ({
  createGenerationJob: vi.fn(async (job: Record<string, unknown>) => {
    jobRows.set(job.id as string, { ...job, status: "queued", progress: 0, pathwayId: null, error: null, refunded: false });
  }),
  getGenerationJob: vi.fn(async (id: string) => jobRows.get(id) ?? null),
  updateGenerationJob: vi.fn(async (id: string, patch: Record<string, unknown>) => {
    const existing = jobRows.get(id);
    if (existing) jobRows.set(id, { ...existing, ...patch });
  }),
  pruneGenerationJobs: vi.fn().mockResolvedValue(undefined),
  reconcileOrphanedGenerationJobs: vi.fn().mockResolvedValue(0),
}));

vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    ensureUserCredits: vi.fn().mockResolvedValue(undefined),
    initFreeCreditsForNewUser: vi.fn().mockResolvedValue(undefined),
    deductCredits: vi.fn().mockResolvedValue({ ok: true, freeDeducted: 30, paidDeducted: 0, newFreeBalance: 0, newPaidBalance: 0 }),
    addCredits: vi.fn().mockResolvedValue(undefined),
    refundPathwayGenerationCredits: vi.fn().mockResolvedValue(undefined),
  };
});

import app from "../app";
import { createDevToken, type DevUser } from "../lib/devAuthTokens";
import * as generationJobs from "../lib/generationJobs";
import * as credits from "../lib/credits";

const DEV_USER: DevUser = { id: "dev-user-1", name: "Dev User", email: "dev@biosync.test", plan: "pro", avatar: null };
let authHeader: string;

beforeAll(() => {
  authHeader = `Bearer ${createDevToken(DEV_USER)}`;
});

afterEach(() => {
  vi.mocked(generationJobs.createGenerationJob).mockClear();
  vi.mocked(generationJobs.updateGenerationJob).mockClear();
  vi.mocked(credits.deductCredits).mockClear();
  vi.mocked(credits.refundPathwayGenerationCredits).mockClear();
  insertPathwaySpy.mockClear();
  jobRows.clear();
});

async function waitFor(predicate: () => boolean, timeoutMs = 2000) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error("waitFor timed out");
    await new Promise((r) => setTimeout(r, 10));
  }
}

describe("pathway generation — request-path failure injection", () => {
  it("compensates immediately when job-row creation throws after charging", async () => {
    vi.mocked(generationJobs.createGenerationJob).mockRejectedValueOnce(new Error("db unavailable"));

    const res = await request(app)
      .post("/api/generation/pathway")
      .set("Authorization", authHeader)
      .send({ prompt: "Renal physiology basics for nursing students" });

    expect(res.status).toBe(500);
    expect(credits.deductCredits).toHaveBeenCalled();
    expect(credits.refundPathwayGenerationCredits).toHaveBeenCalledWith(
      "dev-user-1",
      expect.any(Number),
      expect.any(String),
    );
  });

  it("does not start a job when the credit-ledger charge throws", async () => {
    vi.mocked(credits.deductCredits).mockRejectedValueOnce(new Error("ledger write failed"));

    const res = await request(app)
      .post("/api/generation/pathway")
      .set("Authorization", authHeader)
      .send({ prompt: "Renal physiology basics for nursing students" });

    expect(res.status).toBe(500);
    expect(generationJobs.createGenerationJob).not.toHaveBeenCalled();
    expect(credits.refundPathwayGenerationCredits).not.toHaveBeenCalled();
  });

  it("never refunds once the pathway has actually been persisted, even if a later status update throws", async () => {
    // Let job creation + credit charge succeed normally. Make the specific
    // post-persistence "attach pathwayId to the job" update throw — this is
    // exactly the non-critical bookkeeping call a prior implementation let
    // trigger a refund from, after the student already had a real pathway.
    vi.mocked(generationJobs.updateGenerationJob).mockImplementation(async (id: string, patch: Record<string, unknown>) => {
      if ("pathwayId" in patch) throw new Error("status write failed after persistence");
      const existing = jobRows.get(id);
      if (existing) jobRows.set(id, { ...existing, ...patch });
    });

    const res = await request(app)
      .post("/api/generation/pathway")
      .set("Authorization", authHeader)
      .send({ prompt: "Renal physiology basics for nursing students" });

    expect(res.status).toBe(202);
    const { generationId } = res.body as { generationId: string };

    // Give the fire-and-forget background generation time to run to completion.
    await waitFor(() => insertPathwaySpy.mock.calls.length > 0);
    // Allow the post-persistence throw + catch block to execute.
    await new Promise((r) => setTimeout(r, 50));

    expect(insertPathwaySpy).toHaveBeenCalledTimes(1);
    expect(credits.refundPathwayGenerationCredits).not.toHaveBeenCalled();
  });
});
