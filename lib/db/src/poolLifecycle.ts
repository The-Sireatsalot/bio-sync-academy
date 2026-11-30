import type { Pool, PoolConfig } from "pg";

// Explicitly retain pg's existing per-pool max; do not increase connection load.
export const DATABASE_POOL_OPTIONS = {
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
} satisfies PoolConfig;

export type PoolErrorRecord = {
  component: "postgres_pool";
  pool: "application" | "stripe_sync";
  code: string;
};

/**
 * pg-pool removes and closes a failed idle client BEFORE emitting pool.error.
 * Observing the error prevents EventEmitter's fatal unhandled-error behavior.
 * Do not destroy the pool or retry a query: subsequent acquisitions use a
 * remaining healthy client or create a new one; checked-out query errors still
 * reject normally so the caller's transaction/webhook failure policy is intact.
 */
export function attachPoolErrorHandler(
  pool: Pool,
  name: PoolErrorRecord["pool"],
  report: (record: PoolErrorRecord) => void,
): void {
  pool.on("error", (error: Error & { code?: unknown }) => {
    const code = typeof error.code === "string" && /^[0-9A-Z]{5}$/.test(error.code)
      ? error.code : "unknown";
    try {
      // Never log error.message/stack, connection config, or client details.
      report({ component: "postgres_pool", pool: name, code });
    } catch {
      // Even a failed log sink must not crash the process on an idle disconnect.
    }
  });
}