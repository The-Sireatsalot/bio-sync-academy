---
name: Untrusted ZIP extraction
description: Security constraints for extracting user-controlled ZIP-based document formats.
---

Never rely on ZIP central-directory or local-header uncompressed sizes as the final expansion limit. Treat them only as an early rejection optimization, then count actual decompressed bytes and abort the stream at a hard limit.

**Why:** Attackers can forge declared uncompressed sizes. Libraries may detect the mismatch only after fully inflating and buffering the payload, allowing memory-exhaustion denial of service despite apparently safe metadata checks.

**How to apply:** For EPUB, DOCX, PPTX, and other user-controlled ZIP formats, limit compressed upload size, entry count, per-entry output, cumulative output, and concurrency. Include tests with forged size metadata.