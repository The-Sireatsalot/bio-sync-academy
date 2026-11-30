-- Migration: add clerk_sync_failed_at to users table
-- Tracks when syncClerkPlan exhausted all retries so the admin dashboard can
-- surface accounts where Clerk metadata may be out of sync with the DB plan.
-- Cleared back to NULL on the next successful Clerk update for that user.

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "clerk_sync_failed_at" timestamp;
