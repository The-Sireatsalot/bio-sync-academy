import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

const { dbSelect, dbRows, dbShouldFail, dbOrderBy, loggerError } = vi.hoisted(() => ({
  dbSelect: vi.fn(),
  dbRows: [] as Array<{
    id?: string;
    questionData: Record<string, unknown>;
    sourceFileIds?: string[] | null;
    createdAt?: Date;
  }>,
  dbShouldFail: { value: false },
  dbOrderBy: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: "nclex-test-user" }),
}));
vi.mock("@clerk/shared/keys", () => ({ publishableKeyFromHost: () => "" }));
vi.mock("@workspace/integrations-openai-ai-server", () => ({ openai: null }));
vi.mock("../routes/webhooks", async () => {
  const { Router } = await import("express");
  return { default: Router() };
});
vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return { default: Router(), generateExtraPracticeForPathway: vi.fn() };
});
vi.mock("@workspace/db", () => {
  const col = (name: string) => ({ name, queryChunks: [], mapWith: () => {}, mapFromDriverValue: (v: unknown) => v });
  return {
    db: { select: dbSelect },
    pool: { connect: vi.fn() },
    nclexGeneratedQuestionsTable: {
      userId: col("user_id"), questionData: col("question_data"), sourceFileIds: col("source_file_ids"),
      createdAt: col("created_at"),
      id: col("id"),
    },
    nclexFileGenerationsTable: { id: col("id"), userId: col("user_id") },
    files: { id: col("id"), userId: col("user_id") },
  };
});
vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return { ...actual, ensureUserCredits: vi.fn().mockResolvedValue(undefined), deductCredits: vi.fn(), addCredits: vi.fn() };
});

import app from "../app";
import { logger } from "../lib/logger";

vi.spyOn(logger, "error").mockImplementation(loggerError as typeof logger.error);

function configureRows() {
  dbSelect.mockImplementation(() => ({
    from: () => ({
      where: () => {
        const result = dbShouldFail.value
          ? Promise.reject(new Error("relation nclex_generated_questions does not exist"))
          : Promise.resolve(dbRows);
        return {
          then: result.then.bind(result),
          orderBy: (...columns: unknown[]) => {
            dbOrderBy(...columns);
            return {
              limit: () => ({
                offset: () => result,
              }),
            };
          },
        };
      },
    }),
  }));
}

describe("POST /api/nclex/bank-question", () => {
  beforeEach(() => {
    dbRows.length = 0;
    dbShouldFail.value = false;
    dbOrderBy.mockClear();
    loggerError.mockClear();
    configureRows();
  });

  it("returns a static question when generated-question storage fails", async () => {
    dbShouldFail.value = true;
    const response = await request(app)
      .post("/api/nclex/bank-question")
      .send({ categories: ["pharmacology"], types: ["multiple-choice"], difficulty: "medium" });

    expect(response.status).toBe(200);
    expect(response.body.id).toBeTruthy();
    expect(response.body.id).not.toBe("generated-pharm-1");
    expect(response.body.correct).toBeUndefined();
    expect(loggerError).toHaveBeenCalledWith(
      expect.objectContaining({ storage: "nclex_generated_questions" }),
      expect.stringContaining("using static bank"),
    );
  });

  it("merges owned generated questions and preserves filters", async () => {
    dbRows.push({
      questionData: {
        id: "generated-pharm-1", type: "multiple-choice", category: "pharmacology",
        difficulty: "hard", stem: "Generated question", options: ["A", "B"], correct: "A", rationale: "Because",
      },
    });
    const response = await request(app)
      .post("/api/nclex/bank-question")
      .send({ categories: ["pharmacology"], types: ["multiple-choice"], difficulty: "hard", onlyIds: ["generated-pharm-1"] });

    expect(response.status).toBe(200);
    expect(response.body.id).toBe("generated-pharm-1");
    expect(response.body.correct).toBeUndefined();
  });

  it("honors exclusions and reports no match without failing", async () => {
    const response = await request(app)
      .post("/api/nclex/bank-question")
      .send({ categories: ["not-a-real-category"], exclude: [] });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ exhausted: true, noMatch: true });
  });
});

describe("GET /api/nclex/generated", () => {
  beforeEach(() => {
    dbRows.length = 0;
    dbShouldFail.value = false;
    loggerError.mockClear();
    configureRows();
  });

  it("returns only safe generated-question fields with replay metadata", async () => {
    dbRows.push({
      id: "generated-library-1",
      questionData: {
        id: "generated-library-1",
        type: "multiple-choice",
        category: "pharmacology",
        difficulty: "hard",
        stem: "Which medication requires follow-up?",
        options: ["A", "B"],
        correct: "B",
        rationale: "B is unsafe.",
      },
      createdAt: new Date("2026-08-20T12:00:00.000Z"),
    });

    const response = await request(app).get("/api/nclex/generated?limit=20&offset=0");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      limit: 20,
      offset: 0,
      hasMore: false,
      questions: [{
        id: "generated-library-1",
        type: "multiple-choice",
        category: "pharmacology",
        difficulty: "hard",
        createdAt: "2026-08-20T12:00:00.000Z",
      }],
    });
    expect(response.body.questions[0].correct).toBeUndefined();
    expect(response.body.questions[0].options).toEqual(["A", "B"]);
    expect(dbOrderBy).toHaveBeenCalledOnce();
    expect(dbOrderBy.mock.calls[0]).toHaveLength(2);
  });
});