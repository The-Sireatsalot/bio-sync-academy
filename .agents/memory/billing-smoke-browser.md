---
name: Chromium smoke profile cleanup
description: Environment-specific cleanup behavior for headless browser smoke checks.
---

Headless Chromium can continue writing to its temporary profile briefly after receiving SIGTERM. Cleanup must wait for the child exit event, with a bounded fallback, before recursively removing the profile or the check can fail with `ENOTEMPTY`.

**Why:** The billing browser smoke check intermittently reached its assertion but failed during teardown when the profile directory was removed while Chromium still had open files.

**How to apply:** Any future browser-based smoke helper that owns a temporary Chromium profile should stop the process, wait briefly for exit, and use bounded recursive cleanup.