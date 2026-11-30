CREATE TABLE "med_math_problems" (
	"id" text PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"difficulty" integer NOT NULL,
	"stem" text NOT NULL,
	"question" text NOT NULL,
	"answer_type" text NOT NULL,
	"answer" numeric(10, 4),
	"unit" text,
	"rounding_rule" text,
	"tolerance" numeric(6, 4) DEFAULT '0',
	"options" jsonb,
	"correct_option" text,
	"steps" jsonb NOT NULL,
	"formula" text NOT NULL,
	"is_seed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "med_math_attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"problem_id" text NOT NULL,
	"submitted_answer" text NOT NULL,
	"is_correct" boolean NOT NULL,
	"time_taken_seconds" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "med_math_progress" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"category" text NOT NULL,
	"total_attempted" integer DEFAULT 0 NOT NULL,
	"total_correct" integer DEFAULT 0 NOT NULL,
	"last_attempted_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "med_math_progress_user_id_category_unique" UNIQUE("user_id","category")
);
--> statement-breakpoint
ALTER TABLE "med_math_attempts" ADD CONSTRAINT "med_math_attempts_problem_id_med_math_problems_id_fk" FOREIGN KEY ("problem_id") REFERENCES "public"."med_math_problems"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "med_math_attempts_user_problem_idx" ON "med_math_attempts" USING btree ("user_id","problem_id");
--> statement-breakpoint
CREATE INDEX "med_math_progress_user_category_idx" ON "med_math_progress" USING btree ("user_id","category");
