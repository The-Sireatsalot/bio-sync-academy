---
name: Clerk browser smoke sessions
description: How published browser smoke checks should authenticate without masking Clerk cookie regressions.
---

Published Clerk browser smoke checks should seed a fresh Chromium profile with the signed-in session cookie and observe the app's API requests, rather than injecting a Clerk bearer token.

**Why:** Clerk's own frontend traffic may use authorization headers internally, so checking every browser request creates false failures. The MAIA client contract is specifically cookie credentials for the app API.

**How to apply:** Scope bearer-header assertions to the app's `/api/` requests, record reload-phase API status codes separately from initial authentication traffic, and guard any smoke that sends data with an explicit confirmation value.

For development browser tests using the supported Clerk test-sign-in helper, use a synthetic address under `example.com`, not `example.test`.

**Why:** This development Clerk instance rejects the `.test` address with `form_param_format_invalid`; the same synthetic local part under `example.com` was accepted.

**How to apply:** Use a unique nonpersonal local part and never substitute a real person's mailbox merely to satisfy validation.