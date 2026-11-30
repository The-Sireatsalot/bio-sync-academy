---
name: Paid rationale gating pattern
description: Required pattern for token-gated explanation content on Clinical Hub pages
---

Rule: paid rationale text must never ship in the client bundle. Store it server-side in the credits route's `FEATURE_RATIONALES` map and fetch it only via the entitlement-verified `/credits/rationale/:feature` endpoint after consume/entitlement. Additionally, client paid state (unlocked + rationale maps) must be stored with the owning user id and hidden at render time when the current user id differs — clearing in `useEffect` alone still leaks for one render frame on logout/account switch.

**Why:** Completion code review rejects hub pages that embed rationales client-side (paywall bypass via devtools) or that keep stale paid state across identity changes (shared-device leak).

**How to apply:** For any hub with credit-gated content, retain server-held explanations, entitlement checks, owner-bound client state, and identity guards on asynchronous responses.

Scope exception: the user explicitly approved free, public rationales after answering the five static cardiovascular Pharmacology questions. This does not authorize making other hubs or generated explanations free.

**Why:** These questions accompany the public downloadable cheat sheets; the user required that their explanations not incur credit deductions.

**How to apply:** Treat those static explanations as public content, independent of paid unlocks. Keep shared credit-deduction handlers and other hubs' entitlement rules unchanged.
