---
name: Shared tier-limit + AI generation lib pattern
description: Reusable pattern for adding a new tier-gated AI generation feature (daily limiter + generation helper lib), established for NCLEX AI question generation/breakdown.
---

Convention for adding a new tier-gated AI feature:

- Put the daily-limit logic in a small shared lib (`getPlanName` + `createDailyLimiter`) rather than duplicating per-route counters. `getPlanName` falls back to the Free plan when a user has no Stripe subscription — this is intentional and matches the existing `educator.ts` `getMaiaLimit` convention, not a bug.
- Put AI prompt/response logic (generation + fallback template) in its own lib file, separate from the route file, so routes stay thin (validate → check limiter → call lib → merge/store result).
- Multiple related actions can share ONE daily counter (e.g. NCLEX question generation and NCLEX breakdown both draw from the same `nclexGenLimiter`, with breakdown counting as 1 unit and generation counting per-question). Decide the unit cost per action explicitly — don't assume 1 call = 1 unit.

**Why:** keeps tier-limit semantics consistent across features (MAIA, pathway generation, NCLEX generation) and avoids re-deriving plan-resolution edge cases (e.g. no-subscription → Free) in every new route file.

**How to apply:** when adding a new AI-gated action, check whether it belongs under an existing daily counter (same "class" of usage) before creating a new one, and always resolve plan via the shared `getPlanName` helper rather than reading Stripe subscription state directly in the route.
