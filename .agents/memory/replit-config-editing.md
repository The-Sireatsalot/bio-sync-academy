---
name: Validated .replit edits
description: Environment-specific process for changing the root Replit workflow configuration.
---

Changes to the root `.replit` file must go through the platform's schema-validated replacement flow rather than a direct patch.

**Why:** Direct file edits are rejected, and bypassing validation can leave workflow configuration malformed.

**How to apply:** Write the complete proposed TOML to a workspace temp file, then pass its absolute path to the guarded replacement callback.