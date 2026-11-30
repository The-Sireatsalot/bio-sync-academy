import type { Request } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import {
  ADMIN_EMAILS,
  isAdminEmail,
  normalizeAdminEmail,
} from "@workspace/admin-config";

/**
 * Emails granted admin access across the app (admin dashboard, affiliates
 * console, pathway stone editor). The shared config is used by both packages,
 * while this module remains the server-side authorization boundary.
 */
export { ADMIN_EMAILS, isAdminEmail, normalizeAdminEmail };

type ClerkEmailIdentity = {
  primaryEmailAddress?: {
    emailAddress?: string | null;
    verification?: { status?: string | null } | null;
  } | null;
  emailAddresses?: Array<{
    emailAddress?: string | null;
    verification?: { status?: string | null } | null;
  }>;
};

function resolveClerkIdentity(clerkUser: ClerkEmailIdentity): {
  email: string;
  explicitlyUnverified: boolean;
} {
  const address = clerkUser.primaryEmailAddress ?? clerkUser.emailAddresses?.[0] ?? null;
  return {
    email: address?.emailAddress ?? "",
    // Clerk reports an unconfirmed address as "unverified". Older test doubles
    // and some non-email identity providers omit verification entirely; retain
    // the existing email allowlist behavior for those responses.
    explicitlyUnverified: address?.verification?.status === "unverified",
  };
}

/**
 * Resolves whether the current request belongs to a real admin: checks the
 * Dev Login session first (development), then looks up the Clerk user's
 * email (production). Any route that edits or deletes data belonging to
 * other users (not just the requester) must call this — being logged in is
 * not the same as being an admin.
 */
export async function isAdmin(req: Request): Promise<boolean> {
  const sessionUser = (req.session as any)?.user;
  if (sessionUser && isAdminEmail(sessionUser.email)) return true;

  const clerkAuth = getAuth(req);
  if (clerkAuth?.userId) {
    try {
      const clerkUser = await clerkClient.users.getUser(clerkAuth.userId);
      const identity = resolveClerkIdentity(clerkUser);
      return !identity.explicitlyUnverified && isAdminEmail(identity.email);
    } catch {
      return false;
    }
  }
  return false;
}
