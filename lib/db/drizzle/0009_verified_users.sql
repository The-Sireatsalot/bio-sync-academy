-- Adds an admin-managed trust indicator for community pathway publishing.
-- Existing accounts remain unverified and continue through the moderation queue.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "verified" boolean DEFAULT false NOT NULL;