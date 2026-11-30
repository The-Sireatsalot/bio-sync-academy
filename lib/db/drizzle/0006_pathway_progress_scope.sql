-- Migration: scope pathway_step_progress uniqueness (and lookups) to
-- (user_id, pathway_id, step_id) instead of (user_id, step_id).
--
-- Step ids (e.g. "s1", "s2") are only unique within a single pathway, not
-- globally — the official demo pathway and AI-generated pathways can both
-- have a step called "s1". Under the old (user_id, step_id) constraint, a
-- student's progress on step "s1" of one pathway would read/overwrite their
-- progress on step "s1" of a completely different pathway.
--
-- Safe to run against existing data: the old constraint was strictly
-- narrower than the new one (unique on a subset of columns implies unique
-- on the superset), so no existing rows can violate the new constraint.
ALTER TABLE "pathway_step_progress" DROP CONSTRAINT IF EXISTS "pathway_step_progress_user_id_step_id_unique";--> statement-breakpoint
ALTER TABLE "pathway_step_progress" ADD CONSTRAINT "pathway_step_progress_user_id_pathway_id_step_id_unique" UNIQUE("user_id","pathway_id","step_id");
