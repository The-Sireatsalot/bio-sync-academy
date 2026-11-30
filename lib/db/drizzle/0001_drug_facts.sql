-- Migration: add drug_facts table for drug memorization system
-- Applied via: pnpm --filter @workspace/db run push

CREATE TABLE IF NOT EXISTS "drug_facts" (
	"id" text PRIMARY KEY NOT NULL,
	"drug_id" text NOT NULL,
	"drug_name" text NOT NULL,
	"drug_class" text DEFAULT '' NOT NULL,
	"fact_type" text NOT NULL,
	"front" text NOT NULL,
	"back" text NOT NULL,
	"quiz_options" jsonb,
	"quiz_correct" text,
	"source" text DEFAULT 'fda_ai' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "drug_facts_drug_id_fact_type_front_unique" UNIQUE("drug_id","fact_type","front")
);
