---
name: Clerk identity recovery
description: Durable safety rules for repairing duplicate local records created by Clerk identity transitions.
---

The currently authenticated Clerk ID is the canonical account only when its primary email is verified. Same-email local user rows are candidates, never automatic merge targets; legacy IDs are linked in an append-only identity-link record after an explicit reviewed recovery.

**Why:** Development and production Clerk instances can issue different IDs for the same human account, while email-looking matches can also join unrelated users. Silent merging risks private learning data and financial entitlements.

**How to apply:** Generate a persisted dry-run inventory with row counts and billing/identity conflicts first. Require explicit confirmation, lock the canonical account, merge inside one transaction, preserve Stripe relationships, deduplicate grants/entitlements, and surface a recovery-required state at login rather than presenting an empty parallel account.