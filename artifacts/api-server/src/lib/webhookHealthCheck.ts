import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "./logger";
import { STRIPE_WEBHOOK_HEARTBEAT_ID } from "./credits";

const ALERT_WINDOW_HOURS = 24;

/**
 * Checks whether a Stripe webhook has been successfully verified and delivered
 * in the last ALERT_WINDOW_HOURS hours by reading the dedicated heartbeat row
 * in stripe_events (event_id = STRIPE_WEBHOOK_HEARTBEAT_ID).
 *
 * The heartbeat is written by recordWebhookHeartbeat() immediately after
 * signature verification succeeds in the webhook route, independent of which
 * business handler ran — so every legitimately delivered event advances the
 * timestamp, not just ones that trigger credits or idempotency logic.
 *
 * This is a purely passive read — it never modifies any data.
 */
export async function checkStripeWebhookHealth(): Promise<void> {
  try {
    const rows = await db.execute(sql`
      SELECT processed_at
      FROM stripe_events
      WHERE event_id = ${STRIPE_WEBHOOK_HEARTBEAT_ID}
      LIMIT 1
    `);

    if (rows.rows.length === 0) {
      logger.warn(
        { windowHours: ALERT_WINDOW_HOURS },
        "STRIPE_WEBHOOK_ALERT: No Stripe webhook deliveries have ever been recorded. " +
          "Verify the webhook endpoint is reachable and the STRIPE_WEBHOOK_SECRET is correct.",
      );
      return;
    }

    const lastDeliveredAt = new Date((rows.rows[0] as any).processed_at as string);
    const ageMs = Date.now() - lastDeliveredAt.getTime();
    const ageHours = ageMs / (1000 * 60 * 60);

    if (ageHours > ALERT_WINDOW_HOURS) {
      logger.warn(
        {
          lastDeliveredAt: lastDeliveredAt.toISOString(),
          ageHours: Math.round(ageHours * 10) / 10,
          windowHours: ALERT_WINDOW_HOURS,
        },
        `STRIPE_WEBHOOK_ALERT: No Stripe webhook deliveries received in the last ${ALERT_WINDOW_HOURS} hours ` +
          `(last delivery was ${Math.round(ageHours)} h ago). ` +
          "Check that the webhook endpoint is not returning redirects and that Stripe is delivering events.",
      );
    } else {
      logger.info(
        {
          lastDeliveredAt: lastDeliveredAt.toISOString(),
          ageHours: Math.round(ageHours * 10) / 10,
        },
        "Stripe webhook health OK",
      );
    }
  } catch (err: any) {
    // Non-fatal: the check itself failing (e.g. DB unavailable) should not crash the server.
    logger.warn(
      { err: err?.message },
      "Stripe webhook health check failed — could not query stripe_events table",
    );
  }
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * Starts a recurring background job that checks Stripe webhook health once
 * per hour and logs a warning if no verified delivery has been recorded in
 * the last 24 hours. Runs an initial check immediately on startup so a stale
 * endpoint is caught at deploy time rather than waiting for the first interval.
 */
export function startWebhookHealthScheduler(): void {
  // Run immediately on startup
  checkStripeWebhookHealth().catch((err) =>
    logger.error({ err }, "Stripe webhook health check failed on startup"),
  );

  // Then once per hour
  setInterval(() => {
    checkStripeWebhookHealth().catch((err) =>
      logger.error({ err }, "Stripe webhook health check failed"),
    );
  }, HOUR_MS);
}
