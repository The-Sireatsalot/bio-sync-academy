---
name: API typecheck and generated declarations
description: Distinguishing stale workspace declaration failures from errors in API feature code.
---

When API typechecking reports missing or stale generated workspace declarations, first build the referenced packages. If unrelated existing source errors still prevent that build, don't change feature logic to match stale declaration output; use focused tests and the API build, and report the typecheck limitation.

**Why:** The API's TypeScript check can resolve generated package declarations that lag their source, producing errors across otherwise unchanged routes and hiding whether the current feature has diagnostics.

**How to apply:** Look for TS6305 and diagnostics that reflect old schema or exported types. Rebuild the workspace references, then check changed files specifically. Keep unrelated baseline type errors out of the feature patch.