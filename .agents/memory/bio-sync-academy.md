---
name: Bio-Sync Academy platform
description: Full nursing-education SaaS platform overview — auth, tiers, and API response shape quirks not obvious from a single file.
---

- Full nursing ed platform with mock auth via a Dev Login button (bearer token, since third-party cookies are blocked in Canvas iframe embeds — see session-cookies-iframe.md).
- OPENAI_API_KEY is required for MAIA and AI pathway generation; a non-AI template fallback exists for pathway generation without it.
- API response shape is inconsistent by design: drug endpoints return flat arrays, NCLEX endpoints return structured objects. Don't assume a uniform envelope across routes.

## Tier gating is almost entirely frontend, not backend

**Why:** There is no centralized tier-enforcement middleware on the API server. Real backend-side limits are essentially just the 25MB file upload size cap. Everything else (MAIA daily message caps, pathway generation monthly caps, document slot caps, publish caps) is defined and enforced client-side only, as static limit tables in a handful of page components — not tracked/persisted anywhere server-side.

**How to apply:** When asked to change or bypass tier limits (e.g. "unlock all features for testing"), the actual functional gate to change is `SLOT_LIMITS` in `FilesPage.tsx` (the only one that disables a real action, the upload button). `PLAN_LIMITS` in `AccountPage.tsx` and the comparison table in `PricingPage.tsx` are purely informational displays — updating them matters for consistency/avoiding user confusion, but doesn't change actual behavior. Don't assume there's a MAIA-usage-tracking mechanism to bypass — searched and confirmed none exists; the "usage today" numbers shown are hardcoded to 0, not derived from real tracking.

When temporarily disabling tier gating, prefer a per-file `const ALL_FEATURES_UNLOCKED = true` flag next to the limit table rather than deleting the tier data, so it's a one-line revert later.
