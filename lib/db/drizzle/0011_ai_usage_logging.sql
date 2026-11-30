CREATE TABLE IF NOT EXISTS "ai_runtime_settings" (
  "id" text PRIMARY KEY NOT NULL,
  "ai_enabled" boolean NOT NULL DEFAULT true,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
INSERT INTO "ai_runtime_settings" ("id", "ai_enabled")
VALUES ('global', true)
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_provider_usage" (
  "id" uuid PRIMARY KEY NOT NULL,
  "request_id" uuid NOT NULL,
  "job_id" uuid NOT NULL,
  "credit_action" text NOT NULL,
  "provider" text NOT NULL,
  "model" text NOT NULL,
  "is_internal" boolean NOT NULL DEFAULT false,
  "status" text NOT NULL DEFAULT 'completed',
  "input_tokens" integer,
  "output_tokens" integer,
  "estimated_cost_usd" numeric(14, 10),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_provider_usage_created_at_idx"
  ON "ai_provider_usage" ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_provider_usage_internal_created_at_idx"
  ON "ai_provider_usage" ("is_internal", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_provider_usage_action_created_at_idx"
  ON "ai_provider_usage" ("credit_action", "created_at");