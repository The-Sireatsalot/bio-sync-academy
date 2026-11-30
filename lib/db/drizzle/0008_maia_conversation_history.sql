-- Account-owned MAIA history. Legacy conversations keep user_id NULL and are
-- deliberately excluded from the account API.
ALTER TABLE "conversations"
  ADD COLUMN IF NOT EXISTS "user_id" text,
  ADD COLUMN IF NOT EXISTS "settings" jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone NOT NULL DEFAULT now();
ALTER TABLE "conversations"
  ALTER COLUMN "title" SET DEFAULT 'New MAIA chat';
ALTER TABLE "messages"
  ADD COLUMN IF NOT EXISTS "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS "conversations_user_updated_idx"
  ON "conversations" USING btree ("user_id", "updated_at");