import type { Request } from "express";
import { getAuth } from "@clerk/express";
import { getDevUserFromRequest } from "./devAuthTokens";

/**
 * Resolves the current user's stable id, checking Clerk (real users) first,
 * then the Dev Login bearer token (works cross-origin, e.g. Canvas iframe
 * previews), then falling back to the Dev Login cookie session (development
 * only). Mirrors the pattern already used in routes/affiliates.ts — keep new
 * routes consistent with this so authenticated Clerk users aren't silently
 * treated as logged out.
 */
export function getAuthUserId(req: Request): string | null {
  const clerkAuth = getAuth(req);
  if (clerkAuth?.userId) return clerkAuth.userId;
  if (process.env.NODE_ENV !== "production") {
    const devUser = getDevUserFromRequest(req);
    if (devUser) return devUser.id;
    const sessionUser = (req.session as any)?.user;
    return sessionUser?.id || null;
  }
  return null;
}
