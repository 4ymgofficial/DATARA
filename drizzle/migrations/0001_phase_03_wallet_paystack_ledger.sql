CREATE TABLE "reconciliation_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_reference" varchar(80) NOT NULL,
	"scope" varchar(40) NOT NULL,
	"wallet_account_id" uuid,
	"cached_balance_kobo" bigint NOT NULL,
	"ledger_balance_kobo" bigint NOT NULL,
	"discrepancy_kobo" bigint NOT NULL,
	"checked_payments_count" integer DEFAULT 0 NOT NULL,
	"uncredited_successful_payments_count" integer DEFAULT 0 NOT NULL,
	"status" varchar(24) NOT NULL,
	"notes" text,
	"triggered_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "status" SET DEFAULT 'INITIALIZED'::text;--> statement-breakpoint
DROP TYPE "public"."payment_status";--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('INITIALIZED', 'PENDING', 'SUCCESSFUL', 'FAILED', 'ABANDONED', 'REVERSED');--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "status" SET DEFAULT 'INITIALIZED'::"public"."payment_status";--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "status" SET DATA TYPE "public"."payment_status" USING "status"::"public"."payment_status";--> statement-breakpoint
DROP INDEX "payments_user_idx";--> statement-breakpoint
DROP INDEX "ledger_entries_wallet_idx";--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD COLUMN "balance_after_kobo" bigint;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD COLUMN "reversal_of_transaction_id" uuid;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD COLUMN "initiated_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD COLUMN "is_test" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "idempotency_key" varchar(128) NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "purpose" varchar(40) DEFAULT 'WALLET_FUNDING' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "payment_mode" varchar(16) DEFAULT 'TEST' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "currency" varchar(3) DEFAULT 'NGN' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "gateway_reference" varchar(128);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "authorization_url" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "access_code" varchar(128);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "gateway_status" varchar(64);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "gateway_response_message" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "metadata" jsonb;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "credited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "reversed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "wallet_accounts" ADD COLUMN "system_key" varchar(120);--> statement-breakpoint
ALTER TABLE "webhook_events" ADD COLUMN "payment_reference" varchar(80);--> statement-breakpoint
ALTER TABLE "webhook_events" ADD COLUMN "payload_summary" jsonb;--> statement-breakpoint
ALTER TABLE "webhook_events" ADD COLUMN "failure_reason" text;--> statement-breakpoint
ALTER TABLE "reconciliation_records" ADD CONSTRAINT "reconciliation_records_wallet_account_id_wallet_accounts_id_fk" FOREIGN KEY ("wallet_account_id") REFERENCES "public"."wallet_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_records" ADD CONSTRAINT "reconciliation_records_triggered_by_user_id_users_id_fk" FOREIGN KEY ("triggered_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reconciliation_run_ref_uq" ON "reconciliation_records" USING btree ("run_reference");--> statement-breakpoint
CREATE INDEX "reconciliation_status_idx" ON "reconciliation_records" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_initiated_by_user_id_users_id_fk" FOREIGN KEY ("initiated_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ledger_tx_payment_idx" ON "ledger_transactions" USING btree ("related_payment_id");--> statement-breakpoint
CREATE INDEX "ledger_tx_reversal_idx" ON "ledger_transactions" USING btree ("reversal_of_transaction_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_user_idempotency_uq" ON "payments" USING btree ("user_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "payments_user_created_idx" ON "payments" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "payments_status_created_idx" ON "payments" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_accounts_system_key_uq" ON "wallet_accounts" USING btree ("system_key");--> statement-breakpoint
CREATE INDEX "webhook_payment_ref_idx" ON "webhook_events" USING btree ("payment_reference");--> statement-breakpoint
CREATE INDEX "ledger_entries_wallet_idx" ON "ledger_entries" USING btree ("wallet_account_id","created_at");