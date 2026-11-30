import { Router, type Request } from "express";
import { isAdmin } from "../lib/admin";
import {
  createModelInquiry,
  listModelInquiries,
  ModelInquiryValidationError,
  parseModelInquiryInput,
  updateModelInquiryNotification,
  updateModelInquiryStatus,
  type ModelInquiryStatus,
} from "../lib/modelInquiries";
import { emailNewModelInquiry } from "../lib/modelInquiryEmail";
import { logger } from "../lib/logger";
import { areModelInquiriesEnabled } from "../lib/modelInquiryAvailability";

const router = Router();
// This router contains only the three inquiry endpoints. Reject before any
// validation, rate limiting, administrator lookup, database access or email.
router.use(["/models/inquiries", "/admin/model-inquiries"], (_req, res, next) => {
  if (!areModelInquiriesEnabled()) {
    res.status(404).json({ error: "Not found." });
    return;
  }
  next();
});
const RATE_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT = 5;
const requestCounts = new Map<string, { count: number; resetAt: number }>();
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_STATUSES = new Set<ModelInquiryStatus>(["new", "replied", "closed"]);
const ACCEPTED_MESSAGE = "Your inquiry has been received.";

function requestIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function isRateLimited(req: Request): boolean {
  const now = Date.now();
  if (requestCounts.size > 10_000) {
    for (const [key, entry] of requestCounts) {
      if (entry.resetAt <= now) requestCounts.delete(key);
    }
  }
  const key = requestIp(req);
  const current = requestCounts.get(key);
  if (!current || current.resetAt <= now) {
    requestCounts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  current.count += 1;
  return current.count > RATE_LIMIT;
}

function adminRecord(inquiry: Awaited<ReturnType<typeof listModelInquiries>>[number]) {
  return {
    id: inquiry.id,
    type: inquiry.type,
    fields: inquiry.fields,
    status: inquiry.status,
    notificationStatus: inquiry.notificationStatus,
    createdAt: inquiry.createdAt.toISOString(),
    updatedAt: inquiry.updatedAt.toISOString(),
  };
}

router.post("/models/inquiries", async (req, res): Promise<void> => {
  if (isRateLimited(req)) {
    res.status(429).json({ error: "Too many requests. Please try again later." });
    return;
  }

  const body = req.body as unknown;
  if (typeof body === "object" && body !== null && !Array.isArray(body)) {
    const website = (body as Record<string, unknown>).website;
    if (website !== undefined && (typeof website !== "string" || website.length > 120)) {
      res.status(400).json({ error: "Invalid inquiry." });
      return;
    }
    if (typeof website === "string" && website.trim()) {
      res.status(201).json({ message: ACCEPTED_MESSAGE });
      return;
    }
  }

  let input;
  try {
    input = parseModelInquiryInput(body);
  } catch (error) {
    if (error instanceof ModelInquiryValidationError) {
      res.status(400).json({ error: "Please check the form fields and try again." });
      return;
    }
    throw error;
  }

  try {
    const result = await createModelInquiry(input);
    if (result.created) {
      try {
        if (process.env.NODE_ENV === "development" && req.app.locals.modelInquiryEmailMode === "off") {
          await updateModelInquiryNotification(result.inquiry.id, "skipped");
          logger.info(
            { inquiryId: result.inquiry.id, notificationStatus: "skipped" },
            "Model inquiry owner notification skipped in development email-off mode",
          );
        } else {
          await emailNewModelInquiry(result.inquiry);
          await updateModelInquiryNotification(result.inquiry.id, "sent");
        }
      } catch (error) {
        try {
          await updateModelInquiryNotification(result.inquiry.id, "failed");
        } catch {
          // Keep the accepted inquiry even if the notification status update fails.
        }
        logger.error(
          { inquiryId: result.inquiry.id, errorType: error instanceof Error ? error.name : "unknown" },
          "Model inquiry was stored but owner notification failed",
        );
      }
    }
    res.status(201).json({ message: ACCEPTED_MESSAGE });
  } catch (error) {
    logger.error({ errorType: error instanceof Error ? error.name : "unknown" }, "Model inquiry could not be stored");
    res.status(503).json({ error: "We couldn't save your inquiry. Please try again." });
  }
});

router.get("/admin/model-inquiries", async (req, res): Promise<void> => {
  try {
    if (!(await isAdmin(req))) {
      res.status(403).json({ error: "Admin access required" });
      return;
    }
    const inquiries = await listModelInquiries();
    res.json({ inquiries: inquiries.map(adminRecord) });
  } catch (error) {
    logger.error({ error }, "Admin model inquiry list failed");
    res.status(503).json({ error: "Model inquiries are unavailable." });
  }
});

router.patch("/admin/model-inquiries/:id", async (req, res): Promise<void> => {
  try {
    if (!(await isAdmin(req))) {
      res.status(403).json({ error: "Admin access required" });
      return;
    }
    const { id } = req.params;
    if (!UUID_PATTERN.test(id)) {
      res.status(400).json({ error: "Invalid inquiry id." });
      return;
    }
    const body = req.body as unknown;
    if (
      typeof body !== "object" || body === null || Array.isArray(body)
      || Object.keys(body).length !== 1
      || typeof (body as Record<string, unknown>).status !== "string"
      || !VALID_STATUSES.has((body as Record<string, unknown>).status as ModelInquiryStatus)
    ) {
      res.status(400).json({ error: "Invalid inquiry status." });
      return;
    }
    const inquiry = await updateModelInquiryStatus(
      id,
      (body as { status: ModelInquiryStatus }).status,
    );
    if (!inquiry) {
      res.status(404).json({ error: "Inquiry not found." });
      return;
    }
    res.json({ inquiry: adminRecord(inquiry) });
  } catch (error) {
    logger.error({ error }, "Admin model inquiry update failed");
    res.status(503).json({ error: "The inquiry could not be updated." });
  }
});

export default router;
