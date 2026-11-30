---
name: Account-backed MAIA chat history
description: MAIA conversations are owner-scoped server state, while guest sessions remain transient and illustration image data is never persisted.
---

Authenticated MAIA history must be loaded and written through owner-checked conversation APIs; legacy unowned rows stay inaccessible. Guest requests use the existing guest flow and must not create account or browser transcript history. Persist renderable study metadata and learning interaction state, but strip session-only illustration image data before saving.

**Why:** Students expect saved chats to work across refreshes and devices, while guest access and generated media have intentionally different privacy and lifecycle rules.

**How to apply:** Keep conversation identity in provider state, restore settings and block interaction state when loading, scope every read/write/delete by authenticated owner, and scroll only the MAIA message panel.