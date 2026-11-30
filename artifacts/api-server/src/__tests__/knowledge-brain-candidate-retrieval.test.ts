import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";

const mockState = vi.hoisted(() => ({
  selectIndex: 0,
  results: [] as Array<Array<Record<string, unknown>>>,
  captures: [] as Array<{
    where?: unknown;
    orderBy: unknown[];
    limit?: number;
  }>,
}));

vi.mock("@workspace/db", async () => {
  const { integer, pgTable, text } = await import("drizzle-orm/pg-core");
  const fileSourceChunks = pgTable("file_source_chunks", {
    id: text("id"),
    fileId: text("file_id"),
    userId: text("user_id"),
    sourceUnitId: text("source_unit_id"),
    ordinal: integer("ordinal"),
    content: text("content"),
    contentHash: text("content_hash"),
    pageStart: integer("page_start"),
    pageEnd: integer("page_end"),
    section: text("section"),
    sourceName: text("source_name"),
    ingestionStatus: text("ingestion_status"),
  });
  const files = pgTable("files", {
    id: text("id"),
    userId: text("user_id"),
    name: text("name"),
    textContent: text("text_content"),
    charCount: integer("char_count"),
    ingestionStatus: text("ingestion_status"),
  });

  return {
    db: {
      select: vi.fn(() => {
        const selectIndex = mockState.selectIndex++;
        const capture: {
          where?: unknown;
          orderBy: unknown[];
          limit?: number;
        } = { orderBy: [] };
        mockState.captures[selectIndex] = capture;

        const builder: any = {
          from: () => builder,
          where: (condition: unknown) => {
            capture.where = condition;
            return builder;
          },
          orderBy: (...orderBy: unknown[]) => {
            capture.orderBy = orderBy;
            return builder;
          },
          limit: (limit: number) => {
            capture.limit = limit;
            return Promise.resolve(mockState.results[selectIndex] ?? []);
          },
          then: (
            resolve: (value: Array<Record<string, unknown>>) => unknown,
            reject: (reason: unknown) => unknown,
          ) => Promise.resolve(mockState.results[selectIndex] ?? []).then(resolve, reject),
        };
        return builder;
      }),
    },
    files,
    fileSourceChunks,
  };
});

import { MAX_RETRIEVAL_CANDIDATES, retrieveLibraryKnowledge } from "../lib/knowledgeBrain";

describe("MAIA candidate retrieval", () => {
  beforeEach(() => {
    mockState.selectIndex = 0;
    mockState.results = [[], []];
    mockState.captures = [];
  });

  it("scores relevant later-page chunks before the global candidate cap and applies source filters in SQL", async () => {
    const latePage = {
      id: "cardio-page-17",
      fileId: "cardio-file",
      sourceUnitId: "cardio-unit-17",
      sourceName: "CardioRespiratory Lecture.pdf",
      content: "Pulmonary embolism can cause sudden dyspnea.",
      contentHash: "page-17-hash",
      pageStart: 17,
      pageEnd: 17,
      section: null,
      ingestionStatus: "ready",
    };
    mockState.results = [[latePage], []];

    const result = await retrieveLibraryKnowledge("user-1", {
      query: "pulmonary embolism",
      fileIds: ["cardio-file"],
      excludedFileIds: ["unrelated-file"],
    });

    expect(result.chunks[0]).toMatchObject({
      id: "cardio-page-17",
      citation: { pageStart: 17 },
    });

    const candidateQuery = mockState.captures[0];
    expect(candidateQuery.limit).toBe(MAX_RETRIEVAL_CANDIDATES);
    expect(candidateQuery.orderBy).toHaveLength(3);

    const dialect = new PgDialect();
    const relevanceOrder = dialect.sqlToQuery(candidateQuery.orderBy[0] as any);
    expect(relevanceOrder.sql).toContain("position");
    expect(relevanceOrder.sql).toContain("file_source_chunks");
    expect(relevanceOrder.sql).toContain("content");
    expect(dialect.sqlToQuery(candidateQuery.orderBy[1] as any).sql).toContain("file_id");
    expect(dialect.sqlToQuery(candidateQuery.orderBy[2] as any).sql).toContain("ordinal");

    const whereQuery = dialect.sqlToQuery(candidateQuery.where as any);
    const whereParams = whereQuery.params.flatMap((value) => Array.isArray(value) ? value : [value]);
    expect(whereQuery.sql).toContain("file_id");
    expect(whereParams).toContain("cardio-file");
    expect(whereParams).toContain("unrelated-file");
  });
});