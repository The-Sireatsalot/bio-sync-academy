---
name: Document library storage lifecycle
description: Durable private uploads use short-lived object-storage URLs, database upload sessions, and file-row ingestion recovery.
---

New document bytes belong in private App Storage, while PostgreSQL owns the upload session and ingestion lifecycle. Finalization must verify the session owner, object existence, and declared metadata before creating the user-scoped file row.

**Why:** Request-bound local uploads cannot reliably handle large files or survive server restarts, and unsigned object paths would allow cross-user access.

**How to apply:** Keep object downloads behind an owner-authenticated route, enqueue ingestion from persisted processing rows, and clean expired pending upload sessions plus source indexes during failure/deletion paths.