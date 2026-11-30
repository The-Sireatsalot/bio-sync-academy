-- Durable source indexing for MAIA Study Mode. Existing files remain valid;
-- ingestionStatus is separate from the legacy status field for compatibility.
ALTER TABLE "files" ADD COLUMN IF NOT EXISTS "ingestion_status" text NOT NULL DEFAULT 'processing';
ALTER TABLE "files" ADD COLUMN IF NOT EXISTS "ingestion_error" text;
ALTER TABLE "files" ADD COLUMN IF NOT EXISTS "ingestion_attempt" integer NOT NULL DEFAULT 0;
ALTER TABLE "files" ADD COLUMN IF NOT EXISTS "ingested_at" timestamptz;
ALTER TABLE "files" ADD COLUMN IF NOT EXISTS "source_hash" text;
UPDATE "files"
SET "ingestion_status" = CASE WHEN "char_count" > 0 THEN 'ready' ELSE 'failed' END
WHERE "ingestion_status" = 'processing' AND "ingestion_attempt" = 0;

CREATE TABLE IF NOT EXISTS "file_source_units" (
  "id" text PRIMARY KEY NOT NULL,
  "file_id" text NOT NULL,
  "user_id" text NOT NULL,
  "ordinal" integer NOT NULL,
  "kind" text NOT NULL,
  "title" text,
  "page_number" integer,
  "section" text,
  "content" text NOT NULL,
  "char_count" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "file_source_units_file_ordinal_unique" ON "file_source_units" ("file_id", "ordinal");
CREATE INDEX IF NOT EXISTS "file_source_units_user_file_idx" ON "file_source_units" ("user_id", "file_id");

CREATE TABLE IF NOT EXISTS "file_source_chunks" (
  "id" text PRIMARY KEY NOT NULL,
  "file_id" text NOT NULL,
  "user_id" text NOT NULL,
  "source_unit_id" text NOT NULL,
  "ordinal" integer NOT NULL,
  "content" text NOT NULL,
  "content_hash" text NOT NULL,
  "page_start" integer,
  "page_end" integer,
  "section" text,
  "source_name" text NOT NULL,
  "ingestion_status" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "file_source_chunks_file_ordinal_unique" ON "file_source_chunks" ("file_id", "ordinal");
CREATE INDEX IF NOT EXISTS "file_source_chunks_user_status_idx" ON "file_source_chunks" ("user_id", "ingestion_status");
CREATE INDEX IF NOT EXISTS "file_source_chunks_content_hash_idx" ON "file_source_chunks" ("content_hash");