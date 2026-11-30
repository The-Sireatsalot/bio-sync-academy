---
name: Carrying pre-auth intent through Clerk sign-up
description: Pattern for letting an unauthenticated action (referral code, shared-pathway claim, etc.) take effect once the visitor signs up.
---

Bio-Sync Academy's SignUpPage renders Clerk's `<SignUp>` with `routing="path"` and no custom post-signup callback route — there's no server-side hook that fires exactly at account creation. The established pattern for "do X once this visitor becomes a real account" is:

1. Before navigating to `/sign-up` (or `/sign-in`), stash the intent as a plain value in `localStorage` with an expiry timestamp (e.g. `pending_pathway_share_token` / `..._expiry`), not in Clerk `unsafeMetadata` — metadata round-trips are unnecessary when localStorage already survives the redirect.
2. In `AuthContext`'s existing `useEffect` that fires when `clerkUser` becomes truthy (already used for referral-code attribution), check for the pending value, remove it from localStorage *before* firing the API call (so re-renders/StrictMode double-invocation can't double-apply it), then call the backend endpoint and swallow errors silently (stale/invalid token — same failure mode as referral attribution).

**Why:** This mirrors the pre-existing referral-attribution flow (`referral_code` / `referral_code_expiry` in `AuthContext.tsx`), so a second feature (pathway sharing, task 375) reused the exact same shape instead of inventing Clerk metadata plumbing or a new redirect callback.

**How to apply:** Any future "do this after the visitor signs up" feature should follow this same localStorage-expiry-then-claim-on-clerkUser shape rather than adding new Clerk configuration.
