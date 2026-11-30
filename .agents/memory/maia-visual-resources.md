---
name: MAIA visual resources
description: Safety and persistence rules for typed diagrams and explicit AI illustrations in MAIA.
---

Diagrams are the default source-grounded visual and must remain declarative, bounded, and renderable as an accessible outline. Illustrations are explicit, server-owned, source-verified, and session-only: image bytes must be stripped before local persistence or history transport.

**Why:** Base64 image payloads can exceed browser storage and chat payload limits, while unverified visual prompts or citations can bypass the course-source boundary.

**How to apply:** Keep diagram validation and fallback behavior in the shared block renderer; keep illustration generation behind the authenticated server adapter with timeout, cancellation, attribution, and retry state.