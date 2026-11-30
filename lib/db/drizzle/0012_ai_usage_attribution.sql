ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "is_internal" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "ai_provider_usage"
  ADD COLUMN IF NOT EXISTS "user_id" text;
--> statement-breakpoint
ALTER TABLE "ai_provider_usage"
  ADD COLUMN IF NOT EXISTS "image_count" integer;
--> statement-breakpoint
ALTER TABLE "ai_provider_usage"
  ADD COLUMN IF NOT EXISTS "latency_ms" integer;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_provider_usage_user_created_at_idx"
  ON "ai_provider_usage" ("user_id", "created_at");