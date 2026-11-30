CREATE TABLE IF NOT EXISTS "invoice_reconciliation_queue" (
"invoice_id" text PRIMARY KEY NOT NULL,
"event_id" text,
"customer_id" text NOT NULL,
"subscription_id" text NOT NULL,
"amount_paid" integer NOT NULL DEFAULT 0,
"status" text NOT NULL DEFAULT 'pending',
"attempts" integer NOT NULL DEFAULT 0,
"last_error" text,
"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
"created_at" timestamp with time zone DEFAULT now() NOT NULL,
"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "invoice_reconciliation_queue_ready_idx"
  ON "invoice_reconciliation_queue" ("status", "next_attempt_at");