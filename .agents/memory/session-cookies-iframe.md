---
name: Session cookies and cross-origin iframe embeds
description: Why cookie-based sessions can silently fail to persist when the app is viewed via a Canvas/iframe embed, and the fix.
---

Session cookies set with the default `sameSite` (Lax) and `secure: false` will not
persist when the app is loaded inside a cross-origin iframe (e.g. embedded as a
Canvas preview shape). The browser blocks the cookie in that third-party context,
so a login endpoint can return 200 and set-cookie, yet the very next authenticated
request still comes back 401/"Not authenticated" — even though curl against the
same endpoints works fine (curl has no iframe/third-party restriction).

**Why:** Browsers restrict `SameSite=Lax` (and stricter) cookies from being sent on
cross-site subresource requests, which is what happens when JS running inside an
iframe embed calls back to its own origin from a page whose top-level origin differs.

**How to apply:** For apps that may be embedded (Canvas iframes, other iframe
integrations) and rely on `express-session` or similar cookie sessions:
- Set `app.set("trust proxy", 1)` so `req.secure` reflects the real client scheme
  when TLS is terminated by an upstream proxy (Replit's dev/prod proxy).
- Set the session cookie to `{ secure: true, sameSite: "none" }` — necessary but
  **not sufficient**: modern browsers (Chrome's third-party cookie phase-out,
  Safari ITP, Firefox ETP) can block third-party cookies outright regardless of
  SameSite/Secure attributes, so a cookie-only session can still silently fail
  inside a cross-origin iframe embed even after this change.
- For mock/dev-only auth flows (e.g. a "Dev Login" button) that must work inside
  such embeds, don't rely on cookies at all — issue a bearer token from the
  login endpoint, store it in `localStorage` client-side, and send it as
  `Authorization: Bearer <token>` on every request. localStorage/headers aren't
  subject to third-party cookie blocking since they're same-origin app state.
  Keep the cookie session too for the normal (non-embedded) preview path, and
  add a small middleware that populates `req.session.user` from the bearer
  token when present, so existing route handlers that read `req.session.user`
  don't need per-route changes.
- Verify with curl against the real HTTPS domain (not `localhost:80` directly),
  since only the HTTPS path exercises the proxy's `X-Forwarded-Proto` header —
  a plain `curl http://localhost:80/...` will show no `Set-Cookie` at all in this
  configuration and can look like a regression when it isn't.
