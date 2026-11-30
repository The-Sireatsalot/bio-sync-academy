import { Router } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { createDevToken, deleteDevToken, getBearerToken, getDevUserFromRequest } from "../lib/devAuthTokens";
import { storage } from "../stripe/storage";
import { adminSettings } from "../lib/adminSettings";
import {
  getMaxTierEmails,
  planNameToCode,
  resolvePlanName,
} from "../lib/planResolution";
import {
  reconcileClerkIdentity,
  recordClerkDirectorySyncFailure,
} from "../lib/clerkUserDirectory";

const router = Router();

router.get("/auth/me", async (req, res) => {
  // Check Clerk session first (real users)
  const auth = getAuth(req);
  if (auth?.userId) {
    try {
      const client = clerkClient;
      const clerkUser = await client.users.getUser(auth.userId);
      const email = clerkUser.primaryEmailAddress?.emailAddress
        || clerkUser.emailAddresses[0]?.emailAddress
        || "";
      const verifiedPrimaryEmail = clerkUser.primaryEmailAddress?.verification?.status === "verified"
        ? clerkUser.primaryEmailAddress.emailAddress
        : "";
      const name = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim()
        || verifiedPrimaryEmail
        || "User";
      let identityRecovery: Awaited<ReturnType<typeof reconcileClerkIdentity>> = null;

      // Keep the local directory independent from Stripe checkout. A directory
      // repair failure must not block an otherwise valid Clerk login.
      try {
        identityRecovery = await reconcileClerkIdentity({
          id: clerkUser.id,
          email: email || null,
          createdAt: Number.isFinite(clerkUser.createdAt) ? new Date(clerkUser.createdAt) : null,
          emailVerified: clerkUser.primaryEmailAddress?.verification?.status === "verified",
        });
      } catch (syncErr) {
        recordClerkDirectorySyncFailure(syncErr, "login");
        req.log.error({ err: syncErr, userId: clerkUser.id }, "Clerk directory reconciliation failed during login");
      }

      const rawClerkPlan = clerkUser.publicMetadata?.plan;
      let plan = "free";
      try {
        const dbUser = await storage.getUser(auth.userId);
        const subscription = dbUser?.stripeSubscriptionId
          ? await storage.getSubscription(dbUser.stripeSubscriptionId)
          : null;
        const resolvedPlan = resolvePlanName({
          email: dbUser?.email ?? email,
          stripeCustomerId: dbUser?.stripeCustomerId,
          stripeSubscriptionId: dbUser?.stripeSubscriptionId,
          subscriptionStatus: subscription?.status,
          subscriptionMetadata: subscription?.metadata,
          clerkPlan: rawClerkPlan,
        }, getMaxTierEmails());
        plan = planNameToCode(resolvedPlan);
      } catch {
        // Required billing data could not be verified. Do not grant paid
        // access from stale Clerk metadata while the billing state is unknown.
        plan = "free";
      }
      res.json({
        id: clerkUser.id,
        name,
        email,
        plan,
        avatar: clerkUser.imageUrl || null,
        identityRecovery: identityRecovery ?? undefined,
      });
      return;
    } catch (err) {
      req.log.error(err, "Failed to fetch Clerk user");
    }
  }

  if (process.env.NODE_ENV !== "production") {
    // Fall back to Dev Login bearer token (works cross-origin, e.g. Canvas
    // iframe previews where third-party cookies are blocked by the browser).
    const devUser = getDevUserFromRequest(req);
    if (devUser) {
      res.json(devUser);
      return;
    }

    // Fall back to session (Dev Login, same-origin preview)
    if (req.session.user) {
      res.json(req.session.user);
      return;
    }
  }

  res.status(401).json({ error: "Not authenticated" });
});

router.post("/auth/login-dev", (req, res) => {
  if (process.env.NODE_ENV === "production") {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const user = {
    id: "dev-user-1",
    name: "Dev User",
    email: "dev@biosync.test",
    plan: "pro",
    avatar: null
  };
  // Cookie session — works when the app is accessed same-origin.
  req.session.user = user;
  req.session.userId = user.id;
  // Bearer token — works even when embedded cross-origin (Canvas iframe),
  // where third-party cookies are blocked outright by the browser.
  const token = createDevToken(user);
  res.json({ ok: true, token, user });
});

router.post("/auth/logout", (req, res) => {
  deleteDevToken(getBearerToken(req));
  req.session.destroy((err) => {
    if (err) {
      req.log.error(err, "Session destruction failed");
      res.status(500).json({ error: "Could not log out" });
      return;
    }
    res.json({ ok: true });
  });
});

export default router;
