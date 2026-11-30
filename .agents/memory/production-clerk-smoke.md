---
name: Production Clerk smoke access
description: Production admin verification requires a session from the published Clerk instance, not the workspace Clerk secret.
---

The workspace Clerk credentials may target a different instance than the published app; sessions minted locally can be rejected by production even when the admin email exists in the workspace instance.

**Why:** A signed-in production smoke check must not impersonate an administrator or treat a development token as production access.

**How to apply:** Use an approved production session injected into the guarded smoke runner, and report the check as blocked when no such session is available.