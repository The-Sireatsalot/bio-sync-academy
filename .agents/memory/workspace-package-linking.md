---
name: Workspace package linking
description: Local workspace package resolution after adding a new pnpm workspace package
---

After adding a new workspace package, run a normal `pnpm install` before running typechecks or tools that import the package. `pnpm install --lockfile-only` updates the lockfile but can leave the package link unavailable in the current workspace.

**Why:** TypeScript, Vite, and tsx resolved existing workspace packages but failed to resolve the new package until pnpm created its symlink.

**How to apply:** Use lockfile-only when only lock metadata is needed, then run the full install before validating code that imports the new workspace package.