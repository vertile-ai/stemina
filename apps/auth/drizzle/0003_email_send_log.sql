-- One row per account email send attempt (lib/email-log.ts). Additive only: one new table and two indexes; nothing
-- existing is touched. No plain address is stored (sha256 hash + masked form).
CREATE TABLE IF NOT EXISTS "email_send_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"app" text NOT NULL,
	"category" text,
	"template" text,
	"recipient_hash" text NOT NULL,
	"recipient_masked" text NOT NULL,
	"is_test" boolean DEFAULT false NOT NULL,
	"account_id" text,
	"provider" text NOT NULL,
	"status" text NOT NULL,
	"provider_message_id" text,
	"error_code" text,
	"error_message" text,
	"request_id" text,
	CONSTRAINT "email_send_log_status_check" CHECK ("email_send_log"."status" in ('sent', 'failed', 'rejected_quota', 'skipped_unsubscribed', 'blocked_test_guard')),
	CONSTRAINT "email_send_log_provider_check" CHECK ("email_send_log"."provider" in ('resend', 'gmail_smtp', 'none'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "email_send_log_created_at_idx" ON "email_send_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "email_send_log_problems_idx" ON "email_send_log" USING btree ("created_at") WHERE "email_send_log"."status" in ('failed', 'rejected_quota');