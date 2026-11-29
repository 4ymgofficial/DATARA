ALTER TYPE "public"."fulfilment_status" ADD VALUE IF NOT EXISTS 'UNKNOWN';--> statement-breakpoint
ALTER TYPE "public"."supplier_mapping_status" ADD VALUE IF NOT EXISTS 'PENDING_REVIEW';--> statement-breakpoint
ALTER TYPE "public"."supplier_mapping_status" ADD VALUE IF NOT EXISTS 'REJECTED';--> statement-breakpoint
CREATE TYPE "public"."supplier_integration_status" AS ENUM('TEMPLATE_ONLY', 'CONFIGURED', 'VERIFIED', 'ERROR');--> statement-breakpoint
CREATE TYPE "public"."supplier_connection_status" AS ENUM('DISCONNECTED', 'CONNECTED', 'DEGRADED', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."circuit_breaker_state" AS ENUM('CLOSED', 'OPEN', 'HALF_OPEN');--> statement-breakpoint
CREATE TYPE "public"."routing_strategy" AS ENUM('BEST_RELIABILITY', 'LOWEST_ELIGIBLE_COST', 'ADMIN_PRIORITY', 'BALANCED');--> statement-breakpoint
CREATE TYPE "public"."supplier_reconciliation_status" AS ENUM('PENDING_QUERY', 'RESOLVED_SUCCESS', 'RESOLVED_FAILED', 'ESCALATED_ADMIN');--> statement-breakpoint
CREATE TYPE "public"."supplier_job_type" AS ENUM('PRODUCT_SYNC', 'HEALTH_CHECK', 'BALANCE_SYNC', 'RECONCILIATION');--> statement-breakpoint
CREATE TYPE "public"."supplier_job_status" AS ENUM('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "adapter_key" varchar(64) DEFAULT 'TEMPLATE' NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "integration_status" "supplier_integration_status" DEFAULT 'TEMPLATE_ONLY' NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "connection_status" "supplier_connection_status" DEFAULT 'DISCONNECTED' NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "is_suspended" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "suspension_reason" text;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "rate_limit_per_minute" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "api_base_url" varchar(300);--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "allowed_hosts" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "supported_networks" jsonb DEFAULT '["MTN","AIRTEL","GLO","9MOBILE"]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "capabilities" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "docs_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "docs_reference_url" varchar(300);--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "last_health_check_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "last_health_check_status" varchar(32);--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "last_health_check_message" text;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "average_response_ms" integer;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "reliability_score_bps" integer DEFAULT 10000 NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "total_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "successful_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "failed_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "unknown_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "available_balance_kobo" bigint;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "balance_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "circuit_state" "circuit_breaker_state" DEFAULT 'CLOSED' NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "circuit_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "circuit_next_retry_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "consecutive_failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "consecutive_timeouts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_rate_limit_positive" CHECK ("suppliers"."rate_limit_per_minute" > 0);--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_reliability_bps_range" CHECK ("suppliers"."reliability_score_bps" >= 0 AND "suppliers"."reliability_score_bps" <= 10000);--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_balance_non_negative" CHECK ("suppliers"."available_balance_kobo" IS NULL OR "suppliers"."available_balance_kobo" >= 0);--> statement-breakpoint
CREATE INDEX "suppliers_active_priority_idx" ON "suppliers" USING btree ("is_active","is_suspended","priority_order");--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "network_code" "network_code";--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "allowance_mb" integer;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "validity_days" integer;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "delivery_method" varchar(64);--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "restrictions" jsonb;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "confidence_score_bps" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "match_warnings" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "approved_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "rejected_reason" text;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD CONSTRAINT "supplier_confidence_bps_range" CHECK ("supplier_product_mappings"."confidence_score_bps" >= 0 AND "supplier_product_mappings"."confidence_score_bps" <= 10000);--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD CONSTRAINT "supplier_product_mappings_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supplier_mapping_status_idx" ON "supplier_product_mappings" USING btree ("supplier_id","mapping_status","is_active");--> statement-breakpoint
ALTER TABLE "fulfilment_attempts" ADD COLUMN "outcome_category" varchar(32);--> statement-breakpoint
ALTER TABLE "fulfilment_attempts" ADD COLUMN "response_time_ms" integer;--> statement-breakpoint
CREATE TABLE "supplier_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"supplier_id" uuid NOT NULL,
	"key_name" varchar(64) NOT NULL,
	"encrypted_value" text NOT NULL,
	"key_fingerprint" varchar(32) NOT NULL,
	"key_version" integer DEFAULT 1 NOT NULL,
	"updated_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "routing_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"strategy" "routing_strategy" DEFAULT 'BALANCED' NOT NULL,
	"circuit_failure_threshold" integer DEFAULT 5 NOT NULL,
	"circuit_timeout_threshold" integer DEFAULT 3 NOT NULL,
	"circuit_cooldown_seconds" integer DEFAULT 120 NOT NULL,
	"half_open_max_probes" integer DEFAULT 2 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"updated_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "routing_failure_threshold_positive" CHECK ("routing_policies"."circuit_failure_threshold" >= 1),
	CONSTRAINT "routing_timeout_threshold_positive" CHECK ("routing_policies"."circuit_timeout_threshold" >= 1),
	CONSTRAINT "routing_cooldown_positive" CHECK ("routing_policies"."circuit_cooldown_seconds" >= 10),
	CONSTRAINT "routing_half_open_probes_positive" CHECK ("routing_policies"."half_open_max_probes" >= 1)
);
--> statement-breakpoint
CREATE TABLE "supplier_routing_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid,
	"data_bundle_id" uuid NOT NULL,
	"network_code" "network_code" NOT NULL,
	"strategy" "routing_strategy" NOT NULL,
	"selected_supplier_id" uuid,
	"selection_reason" text NOT NULL,
	"candidates_evaluated" integer DEFAULT 0 NOT NULL,
	"rejected_candidates" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_simulation" boolean DEFAULT true NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "routing_candidates_non_negative" CHECK ("supplier_routing_decisions"."candidates_evaluated" >= 0)
);
--> statement-breakpoint
CREATE TABLE "supplier_health_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"supplier_id" uuid NOT NULL,
	"check_type" varchar(32) NOT NULL,
	"connection_status" "supplier_connection_status" NOT NULL,
	"response_time_ms" integer,
	"http_status" integer,
	"error_code" varchar(64),
	"message" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "supplier_reconciliation_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fulfilment_attempt_id" uuid,
	"order_id" uuid,
	"supplier_id" uuid NOT NULL,
	"internal_reference" varchar(80) NOT NULL,
	"supplier_reference" varchar(128),
	"idempotency_key" varchar(128) NOT NULL,
	"outcome" varchar(32) DEFAULT 'UNKNOWN' NOT NULL,
	"reconciliation_status" "supplier_reconciliation_status" DEFAULT 'PENDING_QUERY' NOT NULL,
	"query_attempts" integer DEFAULT 0 NOT NULL,
	"max_query_attempts" integer DEFAULT 5 NOT NULL,
	"next_query_at" timestamp with time zone,
	"last_queried_at" timestamp with time zone,
	"last_provider_message" text,
	"resolved_by_user_id" uuid,
	"resolution_note" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_recon_query_attempts_non_negative" CHECK ("supplier_reconciliation_cases"."query_attempts" >= 0),
	CONSTRAINT "supplier_recon_max_attempts_positive" CHECK ("supplier_reconciliation_cases"."max_query_attempts" >= 1)
);
--> statement-breakpoint
CREATE TABLE "supplier_background_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_type" "supplier_job_type" NOT NULL,
	"supplier_id" uuid,
	"idempotency_key" varchar(128) NOT NULL,
	"status" "supplier_job_status" DEFAULT 'QUEUED' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 4 NOT NULL,
	"next_run_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"last_error" text,
	"result_summary" jsonb,
	"triggered_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_jobs_attempt_non_negative" CHECK ("supplier_background_jobs"."attempt_count" >= 0),
	CONSTRAINT "supplier_jobs_max_attempts_positive" CHECK ("supplier_background_jobs"."max_attempts" >= 1)
);
--> statement-breakpoint
ALTER TABLE "supplier_credentials" ADD CONSTRAINT "supplier_credentials_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credentials" ADD CONSTRAINT "supplier_credentials_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routing_policies" ADD CONSTRAINT "routing_policies_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_routing_decisions" ADD CONSTRAINT "supplier_routing_decisions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_routing_decisions" ADD CONSTRAINT "supplier_routing_decisions_data_bundle_id_data_bundles_id_fk" FOREIGN KEY ("data_bundle_id") REFERENCES "public"."data_bundles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_routing_decisions" ADD CONSTRAINT "supplier_routing_decisions_selected_supplier_id_suppliers_id_fk" FOREIGN KEY ("selected_supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_routing_decisions" ADD CONSTRAINT "supplier_routing_decisions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_health_logs" ADD CONSTRAINT "supplier_health_logs_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_reconciliation_cases" ADD CONSTRAINT "supplier_recon_attempt_fk" FOREIGN KEY ("fulfilment_attempt_id") REFERENCES "public"."fulfilment_attempts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_reconciliation_cases" ADD CONSTRAINT "supplier_recon_order_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_reconciliation_cases" ADD CONSTRAINT "supplier_recon_supplier_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_reconciliation_cases" ADD CONSTRAINT "supplier_recon_resolver_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_background_jobs" ADD CONSTRAINT "supplier_jobs_supplier_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_background_jobs" ADD CONSTRAINT "supplier_jobs_user_fk" FOREIGN KEY ("triggered_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_credentials_supplier_key_uq" ON "supplier_credentials" USING btree ("supplier_id","key_name");--> statement-breakpoint
CREATE INDEX "supplier_credentials_supplier_idx" ON "supplier_credentials" USING btree ("supplier_id");--> statement-breakpoint
CREATE UNIQUE INDEX "routing_policies_code_uq" ON "routing_policies" USING btree ("code");--> statement-breakpoint
CREATE INDEX "supplier_routing_decisions_bundle_idx" ON "supplier_routing_decisions" USING btree ("data_bundle_id","created_at");--> statement-breakpoint
CREATE INDEX "supplier_routing_decisions_supplier_idx" ON "supplier_routing_decisions" USING btree ("selected_supplier_id","created_at");--> statement-breakpoint
CREATE INDEX "supplier_health_logs_supplier_idx" ON "supplier_health_logs" USING btree ("supplier_id","checked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_recon_idempotency_uq" ON "supplier_reconciliation_cases" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "supplier_recon_status_idx" ON "supplier_reconciliation_cases" USING btree ("reconciliation_status","next_query_at");--> statement-breakpoint
CREATE INDEX "supplier_recon_supplier_idx" ON "supplier_reconciliation_cases" USING btree ("supplier_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_jobs_idempotency_uq" ON "supplier_background_jobs" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "supplier_jobs_status_next_idx" ON "supplier_background_jobs" USING btree ("status","next_run_at");
