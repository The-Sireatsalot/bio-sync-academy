import { logger } from "./logger";

const DAY_MS = 24 * 60 * 60 * 1000;

export function startInvoiceCreditAuditScheduler(runAudit: () => Promise<unknown>) {
  if (process.env.FEATURE_INVOICE_CREDIT_AUDIT !== "true") {
    logger.info("Invoice credit audit scheduler disabled");
    return;
  }
  let running = false;
  const runIfEnabled = async () => {
    if (process.env.FEATURE_INVOICE_CREDIT_AUDIT !== "true" || running) return;
    running = true;
    try {
      await runAudit();
    } catch (error) {
      logger.error({ err: error }, "Scheduled invoice credit audit failed");
    } finally {
      running = false;
    }
  };
  const timer = setInterval(runIfEnabled, DAY_MS);
  timer.unref?.();
  logger.info("Invoice credit audit scheduler enabled (first run after 24 hours)");
}
