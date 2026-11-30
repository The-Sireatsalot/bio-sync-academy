/**
 * Public admin identity configuration shared by the server and frontend.
 *
 * This list is only suitable for client-side visibility hints. Protected
 * operations must continue to use the server-side isAdmin(req) check.
 */
export const ADMIN_EMAILS = [
  "crusius00@gmail.com",
  "chad.l.lewis@endgameenhancements.com",
  "christian.c.lewis@endgameenhancements.com",
] as const;

export function normalizeAdminEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export function isAdminEmail(email: string | null | undefined): boolean {
  const normalizedEmail = normalizeAdminEmail(email);
  return normalizedEmail !== ""
    && ADMIN_EMAILS.some(adminEmail => normalizeAdminEmail(adminEmail) === normalizedEmail);
}