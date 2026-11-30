import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { initNclexTables } from "../lib/nclexSchema";

describe("initNclexTables", () => {
  const query = vi.fn().mockResolvedValue({ rows: [] });
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    process.env.DATABASE_URL = "postgres://test";
    query.mockClear();
  });
  afterEach(() => {
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  it("uses additive idempotent DDL for tables and legacy columns", async () => {
    await initNclexTables({ query });
    const sql = query.mock.calls[0][0] as string;
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS nclex_file_generations");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS nclex_generated_questions");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS added_question_ids");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS source_file_ids");
  });

  it("does not reject when schema setup is unavailable", async () => {
    query.mockRejectedValueOnce(new Error("database unavailable"));
    await expect(initNclexTables({ query })).resolves.toBeUndefined();
  });
});