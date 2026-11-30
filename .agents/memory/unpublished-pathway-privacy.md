---
name: Unpublished pathway privacy
description: Security rule for adding pathway workflow states that are not publicly approved.
---

Any pathway status that is not intended for public discovery must be treated as owner-only across every ID-addressable API, not only the primary detail route. Server-side admin authorization must guard administrative list and editor routes.

**Why:** A moderation state can appear private in Discovery while older auxiliary routes or previously issued share capabilities still expose its content.

**How to apply:** When adding or changing pathway statuses, audit detail, progress, grading, practice, admin, and shared-token routes together. Revoke public share capabilities when a pathway enters a non-public state.