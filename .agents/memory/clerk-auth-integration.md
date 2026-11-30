---
name: Clerk Auth integration
description: How Clerk is wired into Bio-Sync Academy (react-router-dom, AuthContext bridge, Dev Login coexistence)
---

## Key decisions

**Auth route boundaries**
This project’s current `@clerk/react` version exposes the hydration-safe signed-in/signed-out boundary as the public `<Show when="signed-in" />` / `<Show when="signed-out" />` API; `SignedIn` and `SignedOut` are not public root exports.

**Why:** Importing the older component names fails the TypeScript build, while `Show` uses Clerk’s own loaded-session state and avoids the app-level auth bridge’s transient false negative.

**How to apply:** Use `Show` for protected route rendering and redirects in new guards unless the Clerk package is deliberately upgraded to a version that publicly exports the older boundary components.

**react-router-dom instead of wouter**
The skill examples use wouter but this project uses react-router-dom v6. ClerkProvider goes inside a component (`AppWithClerk`) that calls `useNavigate()` — which works because it's inside `BrowserRouter` (in main.tsx). routerPush/routerReplace both call `navigate(stripBase(to))`.

**Why:** Migrating from react-router-dom to wouter would touch every Link, Route, useNavigate, and useParams across 30+ pages. Adapting ClerkProvider to use useNavigate is the minimal-risk path.

**How to apply:** Always put ClerkProvider inside a function component that can call useNavigate. Never put it at the same level as BrowserRouter.

## Route paths for sign-in/sign-up

React Router v6: `path="sign-in/*"` (relative, inside the root Route). NOT `path="/sign-in/*"` (absolute). The routes are siblings of the Layout route, not nested inside it.

## AuthContext bridge

AuthContext uses `useUser()` and `useClerk()` from `@clerk/react`. It must therefore be rendered INSIDE `<ClerkProvider>`. The old setup had `<AuthProvider>` in main.tsx (outside App) — it was moved inside App.tsx after ClerkProvider.

AuthContext exposes:
- `login()` — navigate to /sign-in
- `loginDev()` — calls api.auth.loginDev() then re-fetches session user (dev only)
- `logout()` — Clerk signOut OR session destroy depending on which is active
- `isAuthenticated` — true if either Clerk user or session user

## Web auth transport

Real Clerk web sessions use the Clerk cookie only. Do not call `getToken()`, cache Clerk bearer tokens, refresh them on an interval, or retry 401s with a token in the browser API client or MAIA.

**Why:** Manual token refresh created a persistent loop against an obsolete Clerk session and could leave a previously active account selected after the user signed into a different email.

**How to apply:** Browser API requests use `credentials: "include"`. The only bearer token retained is the development-only Dev Login token used by cross-origin Canvas previews.

## Server

app.ts order (critical):
1. pinoHttp
2. `CLERK_PROXY_PATH` proxy middleware (before body parsers — streams raw bytes)
3. cors({ credentials: true, origin: true })
4. express.json() / urlencoded
5. session middleware
6. clerkMiddleware with publishableKeyFromHost
7. /api router

auth.ts /api/auth/me: checks getAuth(req) for Clerk userId first, fetches user from clerkClient(), falls back to req.session.user for Dev Login, 401 if neither.

## CSS / Vite

- Tailwind v4: add `@layer theme, base, clerk, components, utilities;` before `@import 'tailwindcss'` in index.css
- vite.config.ts: `tailwindcss({ optimize: false })` — prevents @clerk/themes layer reordering in prod builds
- Appearance: `cssLayerName: "clerk"`, `baseTheme: dark` from `@clerk/themes`
- `publishableKeyFromHost` imported from `@clerk/react/internal` (not @clerk/shared)

## Env vars (auto-provisioned)

- CLERK_SECRET_KEY, CLERK_PUBLISHABLE_KEY, VITE_CLERK_PUBLISHABLE_KEY — set by setupClerkWhitelabelAuth()
- VITE_CLERK_PROXY_URL — empty in dev (intentional), auto-set in prod

## Production proxy response handling

The production Clerk proxy must buffer dynamic Frontend API responses that do
not include `Content-Length` and resend them with a length header. Replit's
deployment edge rejects the chunked response otherwise, which breaks Clerk
session refresh and makes every authenticated API route return 401.

**Why:** A published deployment can build and serve the app while Clerk token
refresh fails at the proxy boundary; the visible symptoms are broad auth
failures such as MAIA history, chat, rename, and delete all failing together.

**How to apply:** Keep the response-buffering `selfHandleResponse` and
`proxyRes` logic from the current Clerk middleware template in sync with the
project middleware. Do not test this only through the development workflow,
where the Clerk proxy is intentionally disabled.
