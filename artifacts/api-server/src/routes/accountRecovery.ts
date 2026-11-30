import { Router, type Request, type Response } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { randomUUID } from "crypto";
import { pool } from "@workspace/db";
import { getAuthUserId } from "../lib/auth";
import {
  buildAccountRecoveryReport,
  executeAccountRecovery,
  type AccountRecoveryReport,
} from "../lib/accountRecovery";

const router = Router();
const CONFIRMATION = "RECOVER MY ACCOUNT";

async function getVerifiedClerkIdentity(req: Request): Promise<{ id: string; email: string } | null> {
  const userId = getAuthUserId(req);
  const clerkUserId = getAuth(req)?.userId;
  if (!userId || !clerkUserId || userId !== clerkUserId) return null;
  const user = await clerkClient.users.getUser(clerkUserId);
  const emailAddress = user.primaryEmailAddress;
  const email = emailAddress?.emailAddress?.trim().toLowerCase() ?? "";
  if (!email || emailAddress?.verification?.status !== "verified") return null;
  return { id: clerkUserId, email };
}

/**
 * Creates and persists the read-only inventory. Requiring the verified primary
 * email here is what prevents a username, display label, or unverified email
 * from becoming an ownership proof.
 */
router.post("/account-recovery/report", async (req: Request, res: Response) => {
  try {
    const identity = await getVerifiedClerkIdentity(req);
    if (!identity) {
      res.status(403).json({ error: "A verified primary Clerk email is required before account recovery." });
      return;
    }
    const report = await buildAccountRecoveryReport(identity.id, identity.email);
    const reportId = randomUUID();
    await pool.query(
      `INSERT INTO identity_recovery_runs
        (id, canonical_user_id, verified_email, status, dry_run, report, actor_user_id)
       VALUES ($1, $2, $3, 'preview', true, $4::jsonb, $2)`,
      [reportId, identity.id, identity.email, JSON.stringify(report)],
    );
    res.json({
      reportId,
      report,
      confirmationRequired: report.candidates.length > 0,
      confirmationPhrase: report.candidates.length > 0 ? CONFIRMATION : null,
    });
  } catch (err) {
    req.log.error({ err }, "account recovery report failed");
    res.status(500).json({ error: "Could not create an account recovery report." });
  }
});

/**
 * Re-runs the report check and then commits all ownership changes in one
 * transaction. The report ID is bound to the current Clerk ID, so a report
 * cannot be replayed by another signed-in user.
 */
router.post("/account-recovery/confirm", async (req: Request, res: Response) => {
  try {
    const identity = await getVerifiedClerkIdentity(req);
    if (!identity) {
      res.status(403).json({ error: "A verified primary Clerk email is required before account recovery." });
      return;
    }
    if (req.body?.confirmation !== CONFIRMATION) {
      res.status(400).json({ error: `Type "${CONFIRMATION}" to confirm account recovery.` });
      return;
    }
    const reportId = typeof req.body?.reportId === "string" ? req.body.reportId : "";
    if (!reportId) {
      res.status(400).json({ error: "A recovery report ID is required." });
      return;
    }
    const runResult = await pool.query(
      `SELECT id, status, report
         FROM identity_recovery_runs
        WHERE id = $1 AND canonical_user_id = $2 AND verified_email = $3
        FOR UPDATE`,
      [reportId, identity.id, identity.email],
    );
    const run = runResult.rows[0];
    if (!run) {
      res.status(404).json({ error: "Recovery report not found for this verified account." });
      return;
    }
    if (run.status === "completed") {
      res.json({ status: "already_completed", report: run.report });
      return;
    }
    const report = run.report as AccountRecoveryReport;
    const freshReport = await buildAccountRecoveryReport(identity.id, identity.email);
    const storedIds = report.candidates.map((candidate) => candidate.userId).sort();
    const freshIds = freshReport.candidates.map((candidate) => candidate.userId).sort();
    if (
      JSON.stringify(storedIds) !== JSON.stringify(freshIds) ||
      !freshReport.safeToRecover
    ) {
      res.status(409).json({
        error: "The account inventory changed or now contains a conflict. Create a new recovery report and review it again.",
        report: freshReport,
      });
      return;
    }
    const result = await executeAccountRecovery(freshReport);
    await pool.query(
      `UPDATE identity_recovery_runs
          SET status = 'completed', dry_run = false, report = $1::jsonb, completed_at = now()
        WHERE id = $2 AND status = 'preview'`,
      [JSON.stringify(result), reportId],
    );
    res.json({ status: "completed", ...result });
  } catch (err) {
    req.log.error({ err }, "account recovery confirmation failed");
    res.status(409).json({ error: err instanceof Error ? err.message : "Account recovery could not be completed." });
  }
});

export default router;