import type { CookieOptions } from "express-session";

/**
 * The Clerk session and the API share one browser origin in the normal web
 * flow. Keep the cookie available to both dashboard pages and /api routes.
 */
export const sessionCookieOptions: CookieOptions = {
  path: "/",
  secure: true,
  sameSite: "none",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};