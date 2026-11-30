/**
 * In-memory tracker for the Stripe startup backfill result.
 *
 * The backfill runs fire-and-forget after the server starts listening, so
 * callers that want to know whether it succeeded (e.g. the health endpoint)
 * need a place to read the result without querying the database.
 *
 * State transitions:
 *   "pending"  — default; backfill has not finished yet
 *   "success"  — backfill completed without errors
 *   "failed"   — backfill threw; `error` holds the message
 */

export type BackfillStatus = "pending" | "success" | "failed";

export interface BackfillState {
  status: BackfillStatus;
  /** ISO-8601 timestamp of when the backfill finished (success or failure). */
  completedAt: string | null;
  /** Error message when status === "failed"; null otherwise. */
  error: string | null;
}

let _state: BackfillState = {
  status: "pending",
  completedAt: null,
  error: null,
};

/** Read the current backfill result. Safe to call from any module. */
export function getBackfillStatus(): BackfillState {
  return { ..._state };
}

/** Called by runStripeBackfillInBackground on success. */
export function markBackfillSuccess(): void {
  _state = { status: "success", completedAt: new Date().toISOString(), error: null };
}

/** Called by runStripeBackfillInBackground on failure. */
export function markBackfillFailed(err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  _state = { status: "failed", completedAt: new Date().toISOString(), error: message };
}

/** Reset to "pending" — intended for use in tests only. */
export function _resetBackfillStatus(): void {
  _state = { status: "pending", completedAt: null, error: null };
}
