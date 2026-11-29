CREATE TYPE "public"."markup_type" AS ENUM('FIXED_KOBO', 'PERCENTAGE_BPS');--> statement-breakpoint
CREATE TYPE "public"."price_change_type" AS ENUM('CUSTOMER_RETAIL', 'RESELLER', 'PROMO_CUSTOMER', 'PROMO_RESELLER', 'MINIMUM_SELLING', 'RULE_MARKUP');--> statement-breakpoint
CREATE TYPE "public"."pricing_rule_scope" AS ENUM('GLOBAL', 'NETWORK', 'BUNDLE');--> statement-breakpoint
CREATE TYPE "public"."supplier_availability_status" AS ENUM('UNKNOWN', 'AVAILABLE', 'UNAVAILABLE', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "public"."supplier_mapping_status" AS ENUM('UNMAPPED', 'DRAFT', 'VERIFIED', 'DISABLED');--> statement-breakpoint
CREATE TABLE "bundle_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"is_system" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bundle_pricing_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"data_bundle_id" uuid NOT NULL,
	"customer_price_kobo" bigint NOT NULL,
	"reseller_price_kobo" bigint NOT NULL,
	"promo_customer_price_kobo" bigint,
	"promo_reseller_price_kobo" bigint,
	"promo_starts_at" timestamp with time zone,
	"promo_ends_at" timestamp with time zone,
	"is_promo_active" boolean DEFAULT false NOT NULL,
	"min_reseller_tier" varchar(32),
	"min_selling_price_kobo" bigint DEFAULT 0 NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_to" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bundle_pricing_customer_non_negative" CHECK ("bundle_pricing_configs"."customer_price_kobo" >= 0),
	CONSTRAINT "bundle_pricing_reseller_non_negative" CHECK ("bundle_pricing_configs"."reseller_price_kobo" >= 0),
	CONSTRAINT "bundle_pricing_min_selling_non_negative" CHECK ("bundle_pricing_configs"."min_selling_price_kobo" >= 0),
	CONSTRAINT "bundle_pricing_promo_customer_non_negative" CHECK ("bundle_pricing_configs"."promo_customer_price_kobo" IS NULL OR "bundle_pricing_configs"."promo_customer_price_kobo" >= 0),
	CONSTRAINT "bundle_pricing_promo_reseller_non_negative" CHECK ("bundle_pricing_configs"."promo_reseller_price_kobo" IS NULL OR "bundle_pricing_configs"."promo_reseller_price_kobo" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pricing_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"data_bundle_id" uuid,
	"pricing_rule_id" uuid,
	"price_type" "price_change_type" NOT NULL,
	"previous_price_kobo" bigint,
	"new_price_kobo" bigint,
	"previous_metadata" jsonb,
	"new_metadata" jsonb,
	"admin_user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pricing_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(140) NOT NULL,
	"scope" "pricing_rule_scope" NOT NULL,
	"network_id" uuid,
	"data_bundle_id" uuid,
	"target_role" "account_role" NOT NULL,
	"reseller_tier" varchar(32),
	"markup_type" "markup_type" DEFAULT 'FIXED_KOBO' NOT NULL,
	"fixed_markup_kobo" bigint DEFAULT 0 NOT NULL,
	"percentage_markup_bps" integer DEFAULT 0 NOT NULL,
	"min_selling_price_kobo" bigint DEFAULT 0 NOT NULL,
	"priority" integer DEFAULT 100 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_to" timestamp with time zone,
	"updated_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pricing_rules_fixed_markup_non_negative" CHECK ("pricing_rules"."fixed_markup_kobo" >= 0),
	CONSTRAINT "pricing_rules_pct_bps_non_negative" CHECK ("pricing_rules"."percentage_markup_bps" >= 0),
	CONSTRAINT "pricing_rules_min_selling_non_negative" CHECK ("pricing_rules"."min_selling_price_kobo" >= 0)
);
--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" DROP CONSTRAINT "supplier_cost_kobo_non_negative";--> statement-breakpoint
ALTER TABLE "data_bundles" ALTER COLUMN "category" SET DATA TYPE varchar(64);--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ALTER COLUMN "supplier_cost_kobo" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "data_bundles" ADD COLUMN "validity_label" varchar(64) DEFAULT '30 Days' NOT NULL;--> statement-breakpoint
ALTER TABLE "data_bundles" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "data_bundles" ADD COLUMN "is_archived" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "data_bundles" ADD COLUMN "is_featured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "data_bundles" ADD COLUMN "display_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "networks" ADD COLUMN "slug" varchar(64) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "networks" ADD COLUMN "display_name" varchar(120) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "networks" ADD COLUMN "logo_ref" varchar(160);--> statement-breakpoint
ALTER TABLE "networks" ADD COLUMN "brand_color_hex" varchar(16) DEFAULT '#101D3A' NOT NULL;--> statement-breakpoint
ALTER TABLE "networks" ADD COLUMN "is_in_maintenance" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "networks" ADD COLUMN "maintenance_message" text;--> statement-breakpoint
ALTER TABLE "networks" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "supplier_product_name" varchar(160);--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "supplier_category" varchar(64);--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "supplier_availability_status" "supplier_availability_status" DEFAULT 'UNKNOWN' NOT NULL;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "mapping_status" "supplier_mapping_status" DEFAULT 'DRAFT' NOT NULL;--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD COLUMN "last_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "pricing_rule_code" varchar(64);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "pricing_version" integer;--> statement-breakpoint
ALTER TABLE "bundle_pricing_configs" ADD CONSTRAINT "bundle_pricing_configs_data_bundle_id_data_bundles_id_fk" FOREIGN KEY ("data_bundle_id") REFERENCES "public"."data_bundles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bundle_pricing_configs" ADD CONSTRAINT "bundle_pricing_configs_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_history" ADD CONSTRAINT "pricing_history_data_bundle_id_data_bundles_id_fk" FOREIGN KEY ("data_bundle_id") REFERENCES "public"."data_bundles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_history" ADD CONSTRAINT "pricing_history_pricing_rule_id_pricing_rules_id_fk" FOREIGN KEY ("pricing_rule_id") REFERENCES "public"."pricing_rules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_history" ADD CONSTRAINT "pricing_history_admin_user_id_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_network_id_networks_id_fk" FOREIGN KEY ("network_id") REFERENCES "public"."networks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_data_bundle_id_data_bundles_id_fk" FOREIGN KEY ("data_bundle_id") REFERENCES "public"."data_bundles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bundle_categories_code_uq" ON "bundle_categories" USING btree ("code");--> statement-breakpoint
CREATE INDEX "bundle_pricing_configs_bundle_active_idx" ON "bundle_pricing_configs" USING btree ("data_bundle_id","is_active","effective_from");--> statement-breakpoint
CREATE INDEX "pricing_history_bundle_created_idx" ON "pricing_history" USING btree ("data_bundle_id","created_at");--> statement-breakpoint
CREATE INDEX "pricing_history_admin_created_idx" ON "pricing_history" USING btree ("admin_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pricing_rules_code_uq" ON "pricing_rules" USING btree ("code");--> statement-breakpoint
CREATE INDEX "pricing_rules_scope_active_idx" ON "pricing_rules" USING btree ("scope","is_active","target_role");--> statement-breakpoint
CREATE INDEX "data_bundles_network_active_idx" ON "data_bundles" USING btree ("network_id","is_active","is_archived");--> statement-breakpoint
CREATE INDEX "data_bundles_category_idx" ON "data_bundles" USING btree ("category");--> statement-breakpoint
CREATE INDEX "networks_slug_idx" ON "networks" USING btree ("slug");--> statement-breakpoint
ALTER TABLE "supplier_product_mappings" ADD CONSTRAINT "supplier_cost_kobo_non_negative" CHECK ("supplier_product_mappings"."supplier_cost_kobo" IS NULL OR "supplier_product_mappings"."supplier_cost_kobo" >= 0);