---
name: Public billing sales policy
description: Owner requirements for public paid-tier configuration and billing contact actions.
---

Production rollout instructions must explicitly set `BILLING_PUBLIC_PAID_TIERS=pro`,
even when Pro is the unset default. Public sales availability must not be treated
as permission to downgrade existing higher-tier subscribers.

**Why:** The owner explicitly required Pro in production configuration while
keeping the underlying price, allotment, and invoice behavior unchanged.

**How to apply:** Keep new-sales gates separate from entitlement resolution.
Do not infer authorization to publish from approval to implement billing changes.

Billing contact actions must reuse the app's established Contact link until the
owner confirms the proposed separate support mailbox exists.

**Why:** The owner has not confirmed that mailbox; sending billing help there
could leave a customer's request unanswered.

**How to apply:** Reuse the same Contact destination as the footer rather than
inventing or substituting a support address.