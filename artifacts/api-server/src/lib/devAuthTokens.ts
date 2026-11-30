import type { Request } from "express";
import { createHmac } from "crypto";

/**
 * Dev Login identity, kept alongside (not instead of) the cookie session.
 *
 * Cookie sessions do not reliably survive when this app is embedded
 * cross-origin (e.g. a Canvas iframe preview) — modern browsers block
 * third-party cookies outright, independent of SameSite/Secure attributes.
 * Bearer tokens sent via the Authorization header are not subject to that
 * restriction, since they're just app-controlled state read from
 * localStorage on the same origin as the iframe content itself.
 *
 * Tokens are HMAC-signed with SESSION_SECRET so they survive server
 * restarts without needing an in-memory store.
 */
export type DevUser = { id: string; name: string; email: string; plan: string; avatar: string | null };

const DEV_USERS: Record<string, DevUser> = {
  "dev-user-1": { id: "dev-user-1", name: "Dev User", email: "dev@biosync.test", plan: "pro", avatar: null },
};

function signingSecret(): string {
  return process.env.SESSION_SECRET || "dev-fallback-secret-bsa";
}

export function createDevToken(user: DevUser): string {
  const payload = Buffer.from(JSON.stringify({ id: user.id })).toString("base64url");
  const sig = createHmac("sha256", signingSecret()).update(payload).digest("base64url").slice(0, 22);
  return `${payload}.${sig}`;
}

export function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length);
}

export function getDevUserFromRequest(req: Request): DevUser | null {
  const token = getBearerToken(req);
  if (!token) return null;

  const dot = token.lastIndexOf(".");
  if (dot === -1) return null;

  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expectedSig = createHmac("sha256", signingSecret()).update(payload).digest("base64url").slice(0, 22);

  if (sig !== expectedSig) return null;

  try {
    const { id } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return DEV_USERS[id] ?? null;
  } catch {
    return null;
  }
}

export function deleteDevToken(_token: string | null | undefined) {
  // No-op: HMAC tokens are stateless; the client clears localStorage on logout.
}
