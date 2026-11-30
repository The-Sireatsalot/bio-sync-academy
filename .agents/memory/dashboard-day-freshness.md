---
name: Dashboard calendar-day freshness
description: The dashboard's UTC-day rollover contract for client queries and nursing news fallback.
---

Daily dashboard sections share one canonical UTC calendar date. A mounted dashboard needs a reactive signal that changes at the next UTC midnight; date-scoped query keys then refetch daily content and reset local interaction state without a hard reload.

**Why:** A rolling-duration cache or module-load day value keeps yesterday's content visible when a signed-in tab remains open across midnight.

**How to apply:** Keep the server's UTC date convention, include the date in daily dashboard query keys, and make fallback responses carry an explicit freshness indicator so the UI can explain stale nursing headlines.