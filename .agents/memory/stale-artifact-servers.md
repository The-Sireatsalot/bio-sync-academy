---
name: Stale artifact servers after dependency sync
description: Diagnoses stale Vite or API processes after a pnpm dependency update changes package versions.
---

Rule: After a pnpm dependency update, restart existing managed artifact workflows before changing application code to address dev-server module-resolution failures.

**Why:** A long-running process can retain an old pnpm package path after the install replaces it, returning 500s while a second server attempt fails because the original process still owns the port.

**How to apply:** If builds pass but preview errors reference a removed package version and the expected port is occupied, restart the registered artifact workflow and confirm it serves successfully; do not create a replacement workflow or edit feature code.
