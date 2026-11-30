import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

const { execute, warn } = vi.hoisted(() => ({
  execute: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@workspace/db", () => ({
  db: { execute },
}));

vi.mock("../lib/logger", () => ({
  logger: { warn },
}));

let aiUsage: typeof import("../lib/aiUsage");

describe("AI provider usage control", () => {
  beforeEach(async () => {
    vi.resetModules();
    execute.mockReset();
    execute.mockResolvedValue({ rows: [{ ai_enabled: true }] });
    warn.mockReset();
    delete process.env.AI_KILL_SWITCH;
    delete process.env.AI_TEXT_INPUT_USD_PER_MILLION_TOKENS;
    delete process.env.AI_TEXT_OUTPUT_USD_PER_MILLION_TOKENS;
    delete process.env.AI_RECRAFT_USD_PER_IMAGE;
    aiUsage = await import("../lib/aiUsage");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fails open when the first persisted settings read fails", async () => {
    execute.mockRejectedValueOnce(new Error("settings table missing"));

    const operation = await aiUsage.admitAiOperation({
      creditAction: "maia",
      userId: "student-1",
    });

    expect(operation).toMatchObject({ creditAction: "maia", userId: "student-1" });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("fails open when the settings read times out", async () => {
    vi.useFakeTimers();
    execute.mockImplementation(() => new Promise(() => {}));
    const operationPromise = aiUsage.admitAiOperation({
      creditAction: "maia",
      userId: "student-1",
    });
    await vi.advanceTimersByTimeAsync(2_000);

    expect(await operationPromise).toMatchObject({ userId: "student-1" });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("uses the last cached value when an expired settings read fails", async () => {
    vi.useFakeTimers();
    await aiUsage.setAiEnabled(false);
    vi.advanceTimersByTime(10_001);
    execute.mockRejectedValueOnce(new Error("database timeout"));

    expect(await aiUsage.admitAiOperation({ creditAction: "maia", userId: "student-1" }))
      .toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("keeps AI_KILL_SWITCH=true authoritative without querying the database", async () => {
    process.env.AI_KILL_SWITCH = "true";
    execute.mockRejectedValue(new Error("database unavailable"));

    expect(await aiUsage.admitAiOperation({ creditAction: "maia" })).toBeNull();
    expect(execute).not.toHaveBeenCalled();
  });

  it("honors the persisted setting and reports an environment override", async () => {
    await aiUsage.setAiEnabled(false);
    expect(await aiUsage.admitAiOperation({ creditAction: "maia", userId: "student-1" }))
      .toBeNull();

    await aiUsage.setAiEnabled(true);
    process.env.AI_KILL_SWITCH = "true";
    const state = await aiUsage.getAiControlState();
    expect(state).toEqual({
      configuredEnabled: true,
      effectiveEnabled: false,
      forcedOff: true,
    });
    expect(await aiUsage.admitAiOperation({ creditAction: "maia", userId: "student-1" }))
      .toBeNull();
  });

  it("tracks stream usage and persists the internal user ID without blocking the stream", async () => {
    const operation = aiUsage.createAiOperation({
      creditAction: "maia",
      userId: "db-user-id",
    });
    async function* providerStream() {
      yield { choices: [{ delta: { content: "answer" } }] };
      yield {
        choices: [],
        usage: { prompt_tokens: 500, completion_tokens: 250 },
      };
    }

    const stream = await aiUsage.createTrackedAiStream(
      async () => providerStream(),
      operation,
      "test-model",
    );
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);

    expect(chunks).toHaveLength(2);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(execute).toHaveBeenCalledTimes(1);
    const query = new PgDialect().sqlToQuery(execute.mock.calls[0][0] as SQL);
    expect(query.sql).toContain("user_id");
    expect(query.sql).not.toContain("email");
  });

  it("records failed provider creation without changing the thrown error", async () => {
    const operation = aiUsage.createAiOperation({
      creditAction: "maia_guest",
      userId: null,
    });
    const providerError = new Error("provider unavailable");

    await expect(aiUsage.createTrackedAiStream(
      async () => { throw providerError; },
      operation,
      "test-model",
    )).rejects.toBe(providerError);

    await new Promise(resolve => setTimeout(resolve, 0));
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("tracks Recraft image count and latency for a non-streaming provider call", async () => {
    const operation = aiUsage.createAiOperation({
      creditAction: "maia",
      userId: "db-user-id",
    });

    await expect(aiUsage.trackAiCall(
      async () => "generated-image",
      operation,
      "recraftv4_1",
      "recraft",
      1,
    )).resolves.toBe("generated-image");
    await new Promise(resolve => setTimeout(resolve, 0));

    const query = new PgDialect().sqlToQuery(execute.mock.calls[0][0] as SQL);
    expect(query.sql).toContain("user_id");
    expect(query.sql).toContain("image_count");
    expect(query.sql).toContain("latency_ms");
    expect(query.sql).not.toContain("prompt");
  });

  it("filters internal usage through users.is_internal and recalculates cost from current rates", async () => {
    const rows = [{
      credit_action: "maia",
      provider: "replit_openai",
      model: "test-model",
      calls: 2,
      failed_calls: 0,
      token_usage_calls: 1,
      image_usage_calls: 1,
      combined_usage_calls: 0,
      input_tokens: 1_000_000,
      output_tokens: 500_000,
      image_count: 1,
      average_latency_ms: 42,
    }];
    execute.mockResolvedValue({ rows });
    process.env.AI_TEXT_INPUT_USD_PER_MILLION_TOKENS = "0.2";
    process.env.AI_TEXT_OUTPUT_USD_PER_MILLION_TOKENS = "0.8";
    process.env.AI_RECRAFT_USD_PER_IMAGE = "0.03";

    const first = await aiUsage.getAiUsageReport(30, false);
    const query = new PgDialect().sqlToQuery(execute.mock.calls[0][0] as SQL);
    expect(query.sql).toContain("LEFT JOIN users AS internal_user");
    expect(query.sql).toContain("internal_user.is_internal");
    expect(query.sql).not.toContain("usage.is_internal");
    expect(first[0]).toMatchObject({
      estimatedCalls: 2,
      imageCount: 1,
      averageLatencyMs: 42,
      estimatedCostUsd: "0.6300000000",
    });

    process.env.AI_TEXT_INPUT_USD_PER_MILLION_TOKENS = "1";
    const afterRateChange = await aiUsage.getAiUsageReport(30, false);
    expect(afterRateChange[0].estimatedCostUsd).toBe("1.4300000000");
  });
});