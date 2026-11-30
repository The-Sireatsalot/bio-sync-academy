import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { initPathwayGenerationTables } from "../lib/pathwayGenerationSchema";

describe("initPathwayGenerationTables", () => {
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

  it("uses additive idempotent DDL to create the pathway_generations table", async () => {
    await initPathwayGenerationTables({ query });
    const sql = query.mock.calls[0][0] as string;
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS pathway_generations");
    expect(sql).toContain("credits_charged");
    expect(sql).toContain("refunded");
  });

  it("does not reject when schema setup is unavailable", async () => {
    query.mockRejectedValueOnce(new Error("database unavailable"));
    await expect(initPathwayGenerationTables({ query })).resolves.toBeUndefined();
  });
});
