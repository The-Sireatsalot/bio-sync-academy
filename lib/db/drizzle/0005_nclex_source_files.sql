-- Migration: tag AI-generated NCLEX questions with their source files
-- Adds nclex_generated_questions.source_file_ids (which uploaded files a
-- question was generated from — powers the file-picker badge and the
-- "From: <file>" pill) and nclex_file_generations.added_question_ids
-- (the question IDs a generation batch inserted — powers "Practice these
-- questions now"). Both nullable; existing rows are unaffected.

ALTER TABLE "nclex_generated_questions" ADD COLUMN IF NOT EXISTS "source_file_ids" text[];--> statement-breakpoint
ALTER TABLE "nclex_file_generations" ADD COLUMN IF NOT EXISTS "added_question_ids" jsonb;
