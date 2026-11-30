CREATE TABLE IF NOT EXISTS "identity_recovery_runs" (
  "id" text PRIMARY KEY NOT NULL,
  "canonical_user_id" text NOT NULL,
  "verified_email" text NOT NULL,
  "status" text DEFAULT 'preview' NOT NULL,
  "dry_run" boolean DEFAULT true NOT NULL,
  "report" jsonb NOT NULL,
  "actor_user_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "identity_recovery_runs_canonical_idx"
  ON "identity_recovery_runs" USING btree ("canonical_user_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "account_identity_links" (
  "legacy_user_id" text PRIMARY KEY NOT NULL,
  "canonical_user_id" text NOT NULL,
  "verified_email" text NOT NULL,
  "linked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "account_identity_links_canonical_idx"
  ON "account_identity_links" USING btree ("canonical_user_id");