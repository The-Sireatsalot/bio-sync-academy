import { clerkClient } from "@clerk/express";
import { storage } from "../stripe/storage";
import { logger } from "./logger";
import { findIdentityMismatch, type IdentityMismatch } from "./accountRecovery";

const CLERK_PAGE_SIZE = 100;

export type ClerkDirectoryIdentity = {
  id: string;
  email: string | null;
  createdAt: Date | null;
  emailVerified?: boolean;
};

export type DirectorySyncHealth = {
  status: "pending" | "ready" | "degraded";
  message: string | null;
  failedUsers: number;
  lastRunAt: string | null;
};

let syncHealth: DirectorySyncHealth = {
  status: "pending",
  message: "Clerk account reconciliation has not completed yet.",
  failedUsers: 0,
  lastRunAt: null,
};

function getPrimaryEmail(user: {
  primaryEmailAddress?: { emailAddress: string } | null;
  emailAddresses?: Array<{ emailAddress: string }>;
}): string | null {
  return user.primaryEmailAddress?.emailAddress
    ?? user.emailAddresses?.[0]?.emailAddress
    ?? null;
}

function toIdentity(user: any): ClerkDirectoryIdentity {
  return {
    id: user.id,
    email: getPrimaryEmail(user),
    createdAt: Number.isFinite(user.createdAt) ? new Date(user.createdAt) : null,
    emailVerified: user.primaryEmailAddress?.verification?.status === "verified",
  };
}

/**
 * Reconciles one verified Clerk identity into the local directory.
 *
 * The storage upsert only writes identity-owned fields (email and created_at);
 * Stripe customer, subscription, expiry, and sync-status fields are untouched.
 */
export async function reconcileClerkIdentity(identity: ClerkDirectoryIdentity): Promise<IdentityMismatch | null> {
  await storage.upsertUser(identity.id, identity.email, identity.createdAt ?? undefined);
  if (!identity.email || identity.emailVerified !== true) return null;
  return findIdentityMismatch(identity.id, identity.email);
}

/** Fetch the current identity from Clerk and reconcile it into the directory. */
export async function reconcileClerkUser(userId: string): Promise<void> {
  const user = await clerkClient.users.getUser(userId);
  await reconcileClerkIdentity(toIdentity(user));
}

export function getClerkDirectorySyncHealth(): DirectorySyncHealth {
  return { ...syncHealth };
}

/** Record a login/webhook reconciliation outage without blocking authentication. */
export function recordClerkDirectorySyncFailure(err: unknown, context: string): void {
  const message = `Clerk account synchronization is unavailable during ${context}. Retry the repair flow.`;
  setSyncHealth("degraded", message, syncHealth.failedUsers);
  logger.warn({ err, context }, "clerkUserDirectory: identity sync failed");
}

function setSyncHealth(
  status: DirectorySyncHealth["status"],
  message: string | null,
  failedUsers = 0,
): void {
  syncHealth = {
    status,
    message,
    failedUsers,
    lastRunAt: new Date().toISOString(),
  };
}

export type ClerkDirectoryBackfillResult = {
  scanned: number;
  reconciled: number;
  failed: number;
};

/**
 * Reconciles every Clerk account into the local directory.
 *
 * Clerk pages are processed in order and individual account failures are
 * isolated so one malformed account does not prevent the rest from being
 * repaired. A failed page fetch is surfaced as a degraded health state and
 * the next startup/login can retry it.
 */
export async function runClerkDirectoryBackfill(): Promise<ClerkDirectoryBackfillResult> {
  setSyncHealth("pending", "Clerk account reconciliation is in progress.");

  let offset = 0;
  let scanned = 0;
  let reconciled = 0;
  let failed = 0;

  try {
    while (true) {
      const page = await clerkClient.users.getUserList({
        limit: CLERK_PAGE_SIZE,
        offset,
        orderBy: "created_at",
      });

      if (page.data.length === 0) break;

      for (const user of page.data) {
        scanned++;
        try {
          await reconcileClerkIdentity(toIdentity(user));
          reconciled++;
        } catch (err: any) {
          failed++;
          logger.warn(
            { userId: user.id, err: err?.message },
            "clerkUserDirectory: failed to reconcile account",
          );
        }
      }

      offset += page.data.length;
      if (offset >= page.totalCount || page.data.length < CLERK_PAGE_SIZE) break;
    }
  } catch (err: any) {
    const message = "Clerk account reconciliation is unavailable. Retry the repair flow.";
    setSyncHealth("degraded", message, failed);
    logger.warn({ err: err?.message, scanned, reconciled, failed }, "clerkUserDirectory: backfill failed");
    return { scanned, reconciled, failed };
  }

  if (failed > 0) {
    setSyncHealth(
      "degraded",
      `${failed} Clerk account${failed === 1 ? "" : "s"} could not be synchronized. Retry the repair flow.`,
      failed,
    );
  } else {
    setSyncHealth("ready", null);
  }

  logger.info({ scanned, reconciled, failed }, "clerkUserDirectory: backfill complete");
  return { scanned, reconciled, failed };
}