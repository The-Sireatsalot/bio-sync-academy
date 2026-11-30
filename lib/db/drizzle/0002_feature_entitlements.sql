-- Migration: add feature_entitlements table for atomic per-user feature unlock tracking
-- Applied via: pnpm --filter @workspace/db run push

CREATE TABLE IF NOT EXISTS "feature_entitlements" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL,
  "feature_key" text NOT NULL,
  "granted_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "feature_entitlements_user_feature_unique"
  ON "feature_entitlements" ("user_id", "feature_key");
