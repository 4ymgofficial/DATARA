DO $$ BEGIN
  CREATE TYPE "public"."service_category" AS ENUM(
    'DATA',
    'AIRTIME',
    'ELECTRICITY',
    'TV',
    'INTERNET',
    'GIFT_CARDS',
    'GAMING',
    'DIGITAL_PRODUCTS'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  CREATE TYPE "public"."service_product_type" AS ENUM(
    'FIXED_PRICE',
    'FLEXIBLE_AMOUNT',
    'PACKAGE_RENEWAL',
    'DIGITAL_VOUCHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "service_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" "service_category" NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(120) NOT NULL,
	"short_name" varchar(40) NOT NULL,
	"slug" varchar(64) DEFAULT '' NOT NULL,
	"logo_ref" varchar(160),
	"brand_color_hex" varchar(16) DEFAULT '#101D3A' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_in_maintenance" boolean DEFAULT false NOT NULL,
	"maintenance_message" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "service_providers_code_uq" ON "service_providers" USING btree ("code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "service_providers_cat_idx" ON "service_providers" USING btree ("category","is_active");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "service_providers_sort_idx" ON "service_providers" USING btree ("sort_order");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "service_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" "service_category" NOT NULL,
	"provider_id" uuid NOT NULL,
	"sku" varchar(64) NOT NULL,
	"name" varchar(160) NOT NULL,
	"description" text,
	"product_type" "service_product_type" DEFAULT 'FIXED_PRICE' NOT NULL,
	"min_amount_kobo" bigint DEFAULT 0 NOT NULL,
	"max_amount_kobo" bigint DEFAULT 0 NOT NULL,
	"fixed_price_kobo" bigint DEFAULT 0 NOT NULL,
	"customer_discount_percent_bps" integer DEFAULT 0 NOT NULL,
	"reseller_discount_percent_bps" integer DEFAULT 0 NOT NULL,
	"fee_kobo" bigint DEFAULT 0 NOT NULL,
	"input_requirements" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_featured" boolean DEFAULT false NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_products_fixed_price_non_negative" CHECK ("fixed_price_kobo" >= 0),
	CONSTRAINT "service_products_min_amount_non_negative" CHECK ("min_amount_kobo" >= 0),
	CONSTRAINT "service_products_max_amount_non_negative" CHECK ("max_amount_kobo" >= 0),
	CONSTRAINT "service_products_fee_non_negative" CHECK ("fee_kobo" >= 0)
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "service_products" ADD CONSTRAINT "service_products_provider_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."service_providers"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "service_products_sku_uq" ON "service_products" USING btree ("sku");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "service_products_cat_provider_idx" ON "service_products" USING btree ("category","provider_id","is_active");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "service_products_display_order_idx" ON "service_products" USING btree ("display_order");--> statement-breakpoint

ALTER TABLE "orders" ALTER COLUMN "data_bundle_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "network_code" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "service_category" "service_category" DEFAULT 'DATA' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "service_product_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "product_name" varchar(160);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "recipient_identifier" varchar(120);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "service_details" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_service_product_id_fk" FOREIGN KEY ("service_product_id") REFERENCES "public"."service_products"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "orders_service_cat_idx" ON "orders" USING btree ("service_category","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orders_service_product_idx" ON "orders" USING btree ("service_product_id");
