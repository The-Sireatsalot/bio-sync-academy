---
name: Models sandbox safety
description: Separate Models test credentials do not isolate the normal API startup from live Stripe.
---

Models work must remain test-only until the user separately approves live checkout and publishing. Do not restart the normal API merely to preview Models changes unless the launch is proven not to contact live Stripe.

**Why:** Models uses separate sandbox credentials, but normal development startup has used the site's general Stripe credentials for synchronization. A Models test key is not a sandbox boundary for the rest of the server. The user explicitly required fixture-only verification until a sandbox-only interactive launch is approved.

**How to apply:** Use mocked Stripe, database and email fixtures plus compilation checks for unapproved launches. Inspect the entire startup path before any future restart; never infer that a development environment or Models test key makes it sandbox-only. Approval for Models changes does not authorize changes to subscription billing, credits, auth, or live Stripe objects.

Credential-isolated launches must validate environment names inside the Node process, not rely on `env -i` alone. The workspace's Node launcher can introduce shell bookkeeping variables after environment clearing; strip only known harmless bookkeeping and reject all other unapproved names.

**Why:** A sanitized shell command can still reach Node with launcher-added variables. Expanding the credential allowlist to get past a startup failure would weaken the intended isolation.

**How to apply:** Keep the explicit credential allowlist unchanged, log names only, and test rejection of unexpected credentials. Managed artifact commands run from the artifact directory, so use artifact-relative entrypoints.
