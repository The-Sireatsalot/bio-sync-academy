import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

const AI_SETTING_CACHE_TTL_MS = 10_000;
const AI_SETTING_READ_TIMEOUT_MS = 2_000;
const AI_DISABLED_MESSAGE = "AI services are temporarily unavailable. Please try again later.";

type AiUsageStatus = "completed" | "failed" | "interrupted";

export type AiOperation = {
  requestId: string;
  jobId: string;
  creditAction: string;
  userId: string | null;
};

type UsageBearingChunk = {
  usage?: null | {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
  };
};

type UsageRecord = {
  operation: AiOperation;
  provider: string;
  model: string;
  status: AiUsageStatus;
  inputTokens: number | null;
  outputTokens: number | null;
  imageCount: number | null;
  latencyMs: number | null;
};

let cachedAiEnabled: boolean | undefined;
let cachedAiEnabledAt = 0;
let settingRevision = 0;
let pendingRead: Promise<boolean> | null = null;

export function isAiKillSwitchForcedOff(): boolean {
  return process.env.AI_KILL_SWITCH?.trim().toLowerCase() === "true";
}

async function loadPersistedAiEnabled(): Promise<boolean> {
  const result = await db.execute(sql`
    SELECT ai_enabled
    FROM ai_runtime_settings
    WHERE id = 'global'
    LIMIT 1
  `);
  const rows = (result as unknown as { rows?: Array<{ ai_enabled?: unknown }> }).rows;
  if (!Array.isArray(rows) || typeof rows[0]?.ai_enabled !== "boolean") {
    throw new Error("The persisted AI setting is unavailable.");
  }
  return rows[0].ai_enabled;
}

async function loadPersistedAiEnabledWithTimeout(): Promise<boolean> {
  let timeoutId: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      loadPersistedAiEnabled(),
      new Promise<never>((_resolve, reject) => {
        timeoutId = setTimeout(
          () => reject(new Error("Persisted AI setting read timed out.")),
          AI_SETTING_READ_TIMEOUT_MS,
        );
        timeoutId.unref?.();
      }),
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function getPersistedAiEnabled(): Promise<boolean> {
  const now = Date.now();
  if (cachedAiEnabled !== undefined && now - cachedAiEnabledAt < AI_SETTING_CACHE_TTL_MS) {
    return cachedAiEnabled;
  }
  if (pendingRead) return pendingRead;

  const revisionAtReadStart = settingRevision;
  pendingRead = loadPersistedAiEnabledWithTimeout().then((enabled) => {
    if (revisionAtReadStart === settingRevision) {
      cachedAiEnabled = enabled;
      cachedAiEnabledAt = Date.now();
    }
    return enabled;
  }).catch(() => {
    logger.warn("Persisted AI setting read failed; using the last known value or defaulting to enabled");
    return cachedAiEnabled ?? true;
  });
  try {
    return await pendingRead;
  } finally {
    pendingRead = null;
  }
}

export async function getAiControlState(): Promise<{
  configuredEnabled: boolean;
  effectiveEnabled: boolean;
  forcedOff: boolean;
}> {
  const configuredEnabled = await getPersistedAiEnabled();
  const forcedOff = isAiKillSwitchForcedOff();
  return {
    configuredEnabled,
    effectiveEnabled: configuredEnabled && !forcedOff,
    forcedOff,
  };
}

export async function setAiEnabled(enabled: boolean): Promise<void> {
  settingRevision += 1;
  await db.execute(sql`
    INSERT INTO ai_runtime_settings (id, ai_enabled, updated_at)
    VALUES ('global', ${enabled}, now())
    ON CONFLICT (id)
    DO UPDATE SET ai_enabled = EXCLUDED.ai_enabled, updated_at = now()
  `);
  cachedAiEnabled = enabled;
  cachedAiEnabledAt = Date.now();
}

export function createAiOperation(input: {
  creditAction: string;
  userId?: string | null;
}): AiOperation {
  return {
    requestId: randomUUID(),
    jobId: randomUUID(),
    creditAction: input.creditAction,
    userId: input.userId ?? null,
  };
}

/**
 * Admission is the only kill-switch check for a user action. Once admitted,
 * downstream provider work is allowed to finish even if an administrator
 * disables AI while it is running.
 */
export async function admitAiOperation(input: {
  creditAction: string;
  userId?: string | null;
}): Promise<AiOperation | null> {
  const enabled = !isAiKillSwitchForcedOff() && await getPersistedAiEnabled();
  if (!enabled) return null;
  return createAiOperation(input);
}

function safeTokenCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function configuredRate(name: string): number | null {
  const raw = process.env[name]?.trim();
  if (!raw) return null;
  const rate = Number(raw);
  return Number.isFinite(rate) && rate >= 0 ? rate : null;
}

function recordProviderUsage(record: UsageRecord): void {
  void db.execute(sql`
    INSERT INTO ai_provider_usage (
      id,
      request_id,
      job_id,
      user_id,
      credit_action,
      provider,
      model,
      status,
      input_tokens,
      output_tokens,
      image_count,
      latency_ms
    ) VALUES (
      ${randomUUID()}::uuid,
      ${record.operation.requestId}::uuid,
      ${record.operation.jobId}::uuid,
      ${record.operation.userId},
      ${record.operation.creditAction},
      ${record.provider},
      ${record.model},
      ${record.status},
      ${record.inputTokens},
      ${record.outputTokens},
      ${record.imageCount},
      ${record.latencyMs}
    )
  `).catch((error: unknown) => {
    logger.warn(
      { err: error instanceof Error ? error.message : "unknown database error" },
      "AI provider usage log could not be persisted",
    );
  });
}

/**
 * Wraps one provider stream, captures the final usage chunk, and never exposes
 * logging failures to the user request. It deliberately does not re-check the
 * kill switch: callers pass an operation admitted before any credit deduction.
 */
export async function createTrackedAiStream<T extends UsageBearingChunk>(
  createStream: () => Promise<AsyncIterable<T>>,
  operation: AiOperation,
  model: string,
  provider = "replit_openai",
): Promise<AsyncIterable<T>> {
  const startedAt = Date.now();
  let stream: AsyncIterable<T>;
  try {
    stream = await createStream();
  } catch (error) {
    recordProviderUsage({
      operation,
      provider,
      model,
      status: "failed",
      inputTokens: null,
      outputTokens: null,
      imageCount: null,
      latencyMs: Math.max(0, Date.now() - startedAt),
    });
    throw error;
  }

  return {
    async *[Symbol.asyncIterator]() {
      let status: AiUsageStatus = "interrupted";
      let inputTokens: number | null = null;
      let outputTokens: number | null = null;
      try {
        for await (const chunk of stream) {
          if (chunk.usage) {
            inputTokens = safeTokenCount(chunk.usage.prompt_tokens);
            outputTokens = safeTokenCount(chunk.usage.completion_tokens);
          }
          yield chunk;
        }
        status = "completed";
      } catch (error) {
        status = "failed";
        throw error;
      } finally {
        recordProviderUsage({
          operation,
          provider,
          model,
          status,
          inputTokens,
          outputTokens,
          imageCount: null,
          latencyMs: Math.max(0, Date.now() - startedAt),
        });
      }
    },
  };
}

/**
 * Tracks one non-streaming provider call without performing admission. Use
 * only for calls intentionally outside the MAIA chat kill switch, such as
 * Recraft illustrations.
 */
export async function trackAiCall<T>(
  createCall: () => Promise<T>,
  operation: AiOperation,
  model: string,
  provider: string,
  imageCount: number | null,
): Promise<T> {
  const startedAt = Date.now();
  try {
    const result = await createCall();
    recordProviderUsage({
      operation,
      provider,
      model,
      status: "completed",
      inputTokens: null,
      outputTokens: null,
      imageCount,
      latencyMs: Math.max(0, Date.now() - startedAt),
    });
    return result;
  } catch (error) {
    recordProviderUsage({
      operation,
      provider,
      model,
      status: "failed",
      inputTokens: null,
      outputTokens: null,
      imageCount,
      latencyMs: Math.max(0, Date.now() - startedAt),
    });
    throw error;
  }
}

export type AiUsageReportRow = {
  creditAction: string;
  provider: string;
  model: string;
  calls: number;
  failedCalls: number;
  estimatedCalls: number;
  inputTokens: number;
  outputTokens: number;
  imageCount: number;
  averageLatencyMs: number | null;
  estimatedCostUsd: string | null;
};

export async function getAiUsageReport(
  days: number,
  includeInternal: boolean,
): Promise<AiUsageReportRow[]> {
  const internalFilter = includeInternal
    ? sql`true`
    : sql`COALESCE(internal_user.is_internal, false) = false`;
  const result = await db.execute(sql`
    SELECT
      usage.credit_action,
      usage.provider,
      usage.model,
      count(*)::int AS calls,
      count(*) FILTER (WHERE usage.status <> 'completed')::int AS failed_calls,
      count(*) FILTER (
        WHERE usage.input_tokens IS NOT NULL AND usage.output_tokens IS NOT NULL
      )::int AS token_usage_calls,
      count(*) FILTER (
        WHERE COALESCE(usage.image_count, 0) > 0
      )::int AS image_usage_calls,
      count(*) FILTER (
        WHERE usage.input_tokens IS NOT NULL
          AND usage.output_tokens IS NOT NULL
          AND COALESCE(usage.image_count, 0) > 0
      )::int AS combined_usage_calls,
      coalesce(sum(usage.input_tokens) FILTER (
        WHERE usage.input_tokens IS NOT NULL AND usage.output_tokens IS NOT NULL
      ), 0)::int AS input_tokens,
      coalesce(sum(usage.output_tokens) FILTER (
        WHERE usage.input_tokens IS NOT NULL AND usage.output_tokens IS NOT NULL
      ), 0)::int AS output_tokens,
      coalesce(sum(usage.image_count), 0)::int AS image_count,
      round(avg(usage.latency_ms))::int AS average_latency_ms
    FROM ai_provider_usage AS usage
    LEFT JOIN users AS internal_user ON internal_user.id = usage.user_id
    WHERE usage.created_at >= now() - make_interval(days => ${days})
      AND ${internalFilter}
    GROUP BY usage.credit_action, usage.provider, usage.model
    ORDER BY count(*) DESC, usage.credit_action
  `);
  const rows = (result as unknown as {
    rows?: Array<Record<string, unknown>>;
  }).rows;
  if (!Array.isArray(rows)) throw new Error("AI usage report query returned invalid rows.");

  const inputRate = configuredRate("AI_TEXT_INPUT_USD_PER_MILLION_TOKENS");
  const outputRate = configuredRate("AI_TEXT_OUTPUT_USD_PER_MILLION_TOKENS");
  const imageRate = configuredRate("AI_RECRAFT_USD_PER_IMAGE");

  return rows.map((row) => {
    const calls = Number(row.calls ?? 0);
    const tokenUsageCalls = Number(row.token_usage_calls ?? 0);
    const imageUsageCalls = Number(row.image_usage_calls ?? 0);
    const combinedUsageCalls = Number(row.combined_usage_calls ?? 0);
    const inputTokens = Number(row.input_tokens ?? 0);
    const outputTokens = Number(row.output_tokens ?? 0);
    const imageCount = Number(row.image_count ?? 0);
    const hasTokenRates = inputRate !== null && outputRate !== null;
    const estimatedCalls = Math.min(calls, Math.max(0,
      (hasTokenRates ? tokenUsageCalls - combinedUsageCalls : 0)
      + (imageRate !== null ? imageUsageCalls - combinedUsageCalls : 0)
      + (hasTokenRates && imageRate !== null ? combinedUsageCalls : 0),
    ));
    const estimatedCost = estimatedCalls === 0
      ? null
      : (
        (hasTokenRates
          ? (inputTokens * inputRate + outputTokens * outputRate) / 1_000_000
          : 0)
        + (imageRate !== null ? imageCount * imageRate : 0)
      ).toFixed(10);

    return {
      creditAction: String(row.credit_action ?? ""),
      provider: String(row.provider ?? ""),
      model: String(row.model ?? ""),
      calls,
      failedCalls: Number(row.failed_calls ?? 0),
      estimatedCalls,
      inputTokens,
      outputTokens,
      imageCount,
      averageLatencyMs: row.average_latency_ms == null
        ? null
        : Number(row.average_latency_ms),
      estimatedCostUsd: estimatedCost,
    };
  });
}

export const AI_DISABLED_RESPONSE = AI_DISABLED_MESSAGE;