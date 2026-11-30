import { Router } from "express";
import type { Request, Response } from "express";
import { Webhook } from "svix";
import { recordSignupAttribution } from "./affiliates";
import { initFreeCreditsForNewUser } from "../lib/credits";
import {
  reconcileClerkIdentity,
  recordClerkDirectorySyncFailure,
} from "../lib/clerkUserDirectory";

const router = Router();

// POST /api/webhooks/clerk — handle Clerk webhook events (raw body, Svix-verified)
// This router is mounted at "/api/webhooks/clerk" in app.ts, so the route path is "/"
router.post("/", async (req: Request, res: Response) => {
  const secret = process.env.CLERK_WEBHOOK_SECRET;

  if (!secret) {
    req.log.error("CLERK_WEBHOOK_SECRET is not set — rejecting webhook");
    res.status(400).json({ error: "Webhook not configured" });
    return;
  }

  const svixId = req.headers["svix-id"] as string | undefined;
  const svixTimestamp = req.headers["svix-timestamp"] as string | undefined;
  const svixSignature = req.headers["svix-signature"] as string | undefined;

  if (!svixId || !svixTimestamp || !svixSignature) {
    res.status(400).json({ error: "Missing Svix headers" });
    return;
  }

  try {
    const wh = new Webhook(secret);
    wh.verify(req.body as Buffer, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
  } catch (err) {
    req.log.warn({ err }, "Clerk webhook signature verification failed");
    res.status(400).json({ error: "Invalid webhook signature" });
    return;
  }

  let event: {
    type?: string;
    data?: {
      id?: string;
      created_at?: number;
      primary_email_address_id?: string | null;
      email_addresses?: Array<{ id?: string; email_address?: string }>;
      unsafe_metadata?: { referralCode?: string };
    };
  };
  try {
    event = JSON.parse((req.body as Buffer).toString());
  } catch {
    res.status(400).json({ error: "Invalid JSON payload" });
    return;
  }

  if (!event || !event.type) {
    res.status(400).json({ error: "Invalid webhook payload" });
    return;
  }

  if (event.type === "user.created") {
    const userId = event.data?.id;
    const referralCode = event.data?.unsafe_metadata?.referralCode;
    const primaryEmailId = event.data?.primary_email_address_id;
    const email =
      event.data?.email_addresses?.find(address => address.id === primaryEmailId)?.email_address
      ?? event.data?.email_addresses?.[0]?.email_address
      ?? null;
    // Only grant initial credits when the user authenticated via Google OAuth.
    // Clerk is configured in production to restrict sign-ups to Google only;
    // this code-level check ensures free credits are not granted via any other
    // provider should that configuration ever change.
    const externalAccounts: Array<{ provider?: string }> =
      (event.data as any)?.external_accounts ?? [];
    const isGoogleOAuth = externalAccounts.some(a => a.provider === "google" || a.provider === "oauth_google");

    if (userId) {
      try {
        await reconcileClerkIdentity({
          id: userId,
          email,
          createdAt: typeof event.data?.created_at === "number"
            ? new Date(event.data.created_at)
            : null,
        });
      } catch (err) {
        // Startup backfill and the next authenticated request repair temporary
        // outages; do not discard credits/referrals or make Clerk retry storms
        // the only way to recover the directory row.
        recordClerkDirectorySyncFailure(err, "user.created webhook");
        req.log.error({ err, userId }, "Failed to reconcile Clerk user.created event");
      }

      // Initialize free credits on first confirmed Google OAuth sign-in
      if (isGoogleOAuth) {
        try {
          await initFreeCreditsForNewUser(userId);
        } catch (err) {
          req.log.error({ err }, "Failed to initialize free credits for new user");
        }
      } else {
        req.log.info({ userId }, "user.created via non-Google provider — skipping free credit grant");
      }

      if (referralCode) {
        try {
          await recordSignupAttribution({ referredUserId: userId, referralCode });
        } catch (err) {
          req.log.error({ err }, "Failed to record signup attribution");
        }
      }
    }
  }

  res.json({ received: true });
});

export default router;
