import { logger } from "./logger";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends a transactional email. Deliberately deferred: no transactional email
 * provider is connected, and the user chose to ship in-app reminders (banner +
 * streak badge) now rather than wire up an OAuth email connector for this pass.
 * This is a safe no-op that logs the intent — swap in a real provider (e.g.
 * Resend, SendGrid, or a connected Gmail account) when reminder emails are
 * prioritized. See follow-up task for wiring a real provider.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  logger.info({ to: message.to, subject: message.subject }, "Email reminder (no provider configured — logged only)");
}
