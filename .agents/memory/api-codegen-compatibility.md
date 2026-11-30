---
name: API generator compatibility
description: Recognizing the existing Orval/js-yaml import failure without blaming the API contract.
---

The installed Orval generator has failed before reading the API schema because its `js-yaml` import expects a default export. The same failure was reproduced under Node 20 and Node 24.

**Why:** Changing Node versions did not resolve this dependency compatibility issue; treating it as an application-schema error wastes time and can prompt unrelated changes.

**How to apply:** If this exact import error recurs with unchanged dependencies, keep the OpenAPI contract and the existing narrow handwritten API methods aligned rather than editing generated output. Repair generator dependencies as a separately scoped tooling change, then resume generation. Revalidate this note after dependency updates.
