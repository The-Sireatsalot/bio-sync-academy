---
name: AI usage controls and attribution
description: Design constraints for the Bio-Sync MAIA chat toggle, provider usage attribution, and cost reporting.
---

The database-backed AI setting gates new MAIA chat admissions only. When a persisted-setting read fails or times out, use the last known value, or default to enabled if no value has been cached; `AI_KILL_SWITCH=true` remains an explicit override. Admit before charging, then let already-admitted provider work finish without rechecking the setting.

Usage reports should classify authenticated usage by joining the current `users.is_internal` value and recalculate cost from the current text/image rates. Do not add prompt text, email addresses, or new per-row internal/cost snapshots to provider logs. Treat newly added provider call sites explicitly: the chat setting is not automatically a global AI toggle.

**Why:** This keeps MAIA available during a settings-schema/database outage, while internal-account changes and rate corrections affect reports without rewriting usage rows. Pre-attribution usage rows have no `user_id`, so a query-time user join cannot reclassify those historical rows.

**How to apply:** For future AI call sites, decide explicitly whether they should obey the MAIA database toggle or only the emergency environment override. Record the authenticated application user ID, keep logging non-blocking, and do not claim historical rows without user IDs were reclassified.