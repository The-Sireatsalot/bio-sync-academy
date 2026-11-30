---
name: Plan display is server-authoritative
description: Why the UI plan badge must come from the API, not Clerk publicMetadata; dev vs prod Clerk instance gotcha.
---

Rule: the user's plan shown in the UI must come from `/api/auth/me`, which resolves it via the shared billing resolver (active/trialing Stripe subscription + `MAX_TIER_EMAILS` comma-separated email override). Clerk `publicMetadata.plan` is only a no-Stripe-history compatibility fallback.

An active or trialing verified subscription with missing or unknown `planName` metadata receives the existing safe Pro allowance, so Admin Users and the header do not diverge into Free; a missing/inactive mirror after a Stripe pointer always resolves Free.

**Why:** A live account can have a valid active subscription and pointers while webhook metadata is empty. Treating the empty label as Free creates a false discrepancy and can hide paid access even though Stripe entitlement is verified.

**Why:** Replit-managed Clerk has two fully isolated instances (Development/Production) with separate user stores and secret keys. Patching a user's `publicMetadata` via the workspace `CLERK_SECRET_KEY` only affects the dev instance — the published app's users are different records and the workspace cannot read the production secret. This burned a session: owner (`crusius00@gmail.com`) kept showing "free" in prod despite dev metadata being "max".

**How to apply:** to grant an owner/tester a tier, add their email to `MAX_TIER_EMAILS` (shared env var) — works in both environments after a republish; don't try to patch prod Clerk metadata from the workspace. AuthContext fetches `/auth/me` even for Clerk users, identity-binds the response to `clerkUser.id`, and clears the cached plan on identity transitions.
