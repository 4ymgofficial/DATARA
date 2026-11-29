/**
 * Networks, Categories, Data Bundles, Pricing Engine Tables, Suppliers & PriceBooks
 */

import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import {
  accountRoleEnum,
  circuitBreakerStateEnum,
  markupTypeEnum,
  networkCodeEnum,
  priceChangeTypeEnum,
  pricingRuleScopeEnum,
  serviceCategoryEnum,
  serviceProductTypeEnum,
  supplierAvailabilityStatusEnum,
  supplierConnectionStatusEnum,
  supplierIntegrationStatusEnum,
  supplierMappingStatusEnum,
} from './enums';

export const networks = pgTable(
  'networks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: networkCodeEnum('code').notNull(),
    name: varchar('name', { length: 80 }).notNull(),
    slug: varchar('slug', { length: 64 }).notNull().default(''),
    displayName: varchar('display_name', { length: 120 }).notNull().default(''),
    logoRef: varchar('logo_ref', { length: 160 }),
    brandColorHex: varchar('brand_color_hex', { length: 16 }).notNull().default('#101D3A'),
    isActive: boolean('is_active').notNull().default(true),
    isInMaintenance: boolean('is_in_maintenance').notNull().default(false),
    maintenanceMessage: text('maintenance_message'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('networks_code_uq').on(table.code),
    index('networks_slug_idx').on(table.slug),
  ],
);

export const bundleCategories = pgTable(
  'bundle_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    isSystem: boolean('is_system').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('bundle_categories_code_uq').on(table.code)],
);

export const dataBundles = pgTable(
  'data_bundles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    networkId: uuid('network_id')
      .notNull()
      .references(() => networks.id, { onDelete: 'restrict' }),
    sku: varchar('sku', { length: 64 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    category: varchar('category', { length: 64 }).notNull(),
    allowanceMb: integer('allowance_mb').notNull(),
    validityDays: integer('validity_days').notNull(),
    validityLabel: varchar('validity_label', { length: 64 }).notNull().default('30 Days'),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    isArchived: boolean('is_archived').notNull().default(false),
    isFeatured: boolean('is_featured').notNull().default(false),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('data_bundles_sku_uq').on(table.sku),
    index('data_bundles_network_active_idx').on(table.networkId, table.isActive, table.isArchived),
    index('data_bundles_category_idx').on(table.category),
    check('data_bundles_allowance_positive', sql`${table.allowanceMb} > 0`),
    check('data_bundles_validity_positive', sql`${table.validityDays} > 0`),
  ],
);

export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull(),
    name: varchar('name', { length: 140 }).notNull(),
    adapterKey: varchar('adapter_key', { length: 64 }).notNull().default('TEMPLATE'),
    integrationStatus: supplierIntegrationStatusEnum('integration_status')
      .notNull()
      .default('TEMPLATE_ONLY'),
    connectionStatus: supplierConnectionStatusEnum('connection_status')
      .notNull()
      .default('DISCONNECTED'),
    priorityOrder: integer('priority_order').notNull().default(1),
    isActive: boolean('is_active').notNull().default(false),
    isSuspended: boolean('is_suspended').notNull().default(false),
    suspensionReason: text('suspension_reason'),
    timeoutMs: integer('timeout_ms').notNull().default(15000),
    rateLimitPerMinute: integer('rate_limit_per_minute').notNull().default(60),
    apiBaseUrl: varchar('api_base_url', { length: 300 }),
    allowedHosts: jsonb('allowed_hosts').$type<string[]>().notNull().default([]),
    supportedNetworks: jsonb('supported_networks')
      .$type<string[]>()
      .notNull()
      .default(['MTN', 'AIRTEL', 'GLO', '9MOBILE']),
    capabilities: jsonb('capabilities')
      .$type<Record<string, boolean>>()
      .notNull()
      .default({}),
    docsVerified: boolean('docs_verified').notNull().default(false),
    docsReferenceUrl: varchar('docs_reference_url', { length: 300 }),
    lastHealthCheckAt: timestamp('last_health_check_at', { withTimezone: true }),
    lastHealthCheckStatus: varchar('last_health_check_status', { length: 32 }),
    lastHealthCheckMessage: text('last_health_check_message'),
    averageResponseMs: integer('average_response_ms'),
    reliabilityScoreBps: integer('reliability_score_bps').notNull().default(10000),
    totalAttempts: integer('total_attempts').notNull().default(0),
    successfulAttempts: integer('successful_attempts').notNull().default(0),
    failedAttempts: integer('failed_attempts').notNull().default(0),
    unknownAttempts: integer('unknown_attempts').notNull().default(0),
    availableBalanceKobo: bigint('available_balance_kobo', { mode: 'number' }),
    balanceSyncedAt: timestamp('balance_synced_at', { withTimezone: true }),
    circuitState: circuitBreakerStateEnum('circuit_state').notNull().default('CLOSED'),
    circuitOpenedAt: timestamp('circuit_opened_at', { withTimezone: true }),
    circuitNextRetryAt: timestamp('circuit_next_retry_at', { withTimezone: true }),
    consecutiveFailures: integer('consecutive_failures').notNull().default(0),
    consecutiveTimeouts: integer('consecutive_timeouts').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('suppliers_code_uq').on(table.code),
    index('suppliers_active_priority_idx').on(table.isActive, table.isSuspended, table.priorityOrder),
    check('suppliers_timeout_positive', sql`${table.timeoutMs} > 0`),
    check('suppliers_rate_limit_positive', sql`${table.rateLimitPerMinute} > 0`),
    check(
      'suppliers_reliability_bps_range',
      sql`${table.reliabilityScoreBps} >= 0 AND ${table.reliabilityScoreBps} <= 10000`,
    ),
    check(
      'suppliers_balance_non_negative',
      sql`${table.availableBalanceKobo} IS NULL OR ${table.availableBalanceKobo} >= 0`,
    ),
  ],
);

export const supplierProductMappings = pgTable(
  'supplier_product_mappings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'restrict' }),
    dataBundleId: uuid('data_bundle_id')
      .notNull()
      .references(() => dataBundles.id, { onDelete: 'restrict' }),
    externalProductCode: varchar('external_product_code', { length: 120 }).notNull(),
    supplierProductName: varchar('supplier_product_name', { length: 160 }),
    supplierCategory: varchar('supplier_category', { length: 64 }),
    networkCode: networkCodeEnum('network_code'),
    allowanceMb: integer('allowance_mb'),
    validityDays: integer('validity_days'),
    deliveryMethod: varchar('delivery_method', { length: 64 }),
    restrictions: jsonb('restrictions').$type<string[]>(),
    supplierCostKobo: bigint('supplier_cost_kobo', { mode: 'number' }),
    supplierAvailabilityStatus: supplierAvailabilityStatusEnum('supplier_availability_status')
      .notNull()
      .default('UNKNOWN'),
    mappingStatus: supplierMappingStatusEnum('mapping_status').notNull().default('DRAFT'),
    confidenceScoreBps: integer('confidence_score_bps').notNull().default(0),
    matchWarnings: jsonb('match_warnings').$type<string[]>().notNull().default([]),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    rejectedReason: text('rejected_reason'),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('supplier_mapping_uq').on(table.supplierId, table.dataBundleId),
    index('supplier_mapping_status_idx').on(table.supplierId, table.mappingStatus, table.isActive),
    check(
      'supplier_cost_kobo_non_negative',
      sql`${table.supplierCostKobo} IS NULL OR ${table.supplierCostKobo} >= 0`,
    ),
    check(
      'supplier_confidence_bps_range',
      sql`${table.confidenceScoreBps} >= 0 AND ${table.confidenceScoreBps} <= 10000`,
    ),
  ],
);

export const bundlePricingConfigs = pgTable(
  'bundle_pricing_configs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    dataBundleId: uuid('data_bundle_id')
      .notNull()
      .references(() => dataBundles.id, { onDelete: 'restrict' }),
    customerPriceKobo: bigint('customer_price_kobo', { mode: 'number' }).notNull(),
    resellerPriceKobo: bigint('reseller_price_kobo', { mode: 'number' }).notNull(),
    promoCustomerPriceKobo: bigint('promo_customer_price_kobo', { mode: 'number' }),
    promoResellerPriceKobo: bigint('promo_reseller_price_kobo', { mode: 'number' }),
    promoStartsAt: timestamp('promo_starts_at', { withTimezone: true }),
    promoEndsAt: timestamp('promo_ends_at', { withTimezone: true }),
    isPromoActive: boolean('is_promo_active').notNull().default(false),
    minResellerTier: varchar('min_reseller_tier', { length: 32 }),
    minSellingPriceKobo: bigint('min_selling_price_kobo', { mode: 'number' }).notNull().default(0),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).defaultNow().notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    version: integer('version').notNull().default(1),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('bundle_pricing_configs_bundle_active_idx').on(
      table.dataBundleId,
      table.isActive,
      table.effectiveFrom,
    ),
    check('bundle_pricing_customer_non_negative', sql`${table.customerPriceKobo} >= 0`),
    check('bundle_pricing_reseller_non_negative', sql`${table.resellerPriceKobo} >= 0`),
    check('bundle_pricing_min_selling_non_negative', sql`${table.minSellingPriceKobo} >= 0`),
    check(
      'bundle_pricing_promo_customer_non_negative',
      sql`${table.promoCustomerPriceKobo} IS NULL OR ${table.promoCustomerPriceKobo} >= 0`,
    ),
    check(
      'bundle_pricing_promo_reseller_non_negative',
      sql`${table.promoResellerPriceKobo} IS NULL OR ${table.promoResellerPriceKobo} >= 0`,
    ),
  ],
);

export const pricingRules = pgTable(
  'pricing_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull(),
    name: varchar('name', { length: 140 }).notNull(),
    scope: pricingRuleScopeEnum('scope').notNull(),
    networkId: uuid('network_id').references(() => networks.id, { onDelete: 'restrict' }),
    dataBundleId: uuid('data_bundle_id').references(() => dataBundles.id, {
      onDelete: 'restrict',
    }),
    targetRole: accountRoleEnum('target_role').notNull(),
    resellerTier: varchar('reseller_tier', { length: 32 }),
    markupType: markupTypeEnum('markup_type').notNull().default('FIXED_KOBO'),
    fixedMarkupKobo: bigint('fixed_markup_kobo', { mode: 'number' }).notNull().default(0),
    percentageMarkupBps: integer('percentage_markup_bps').notNull().default(0),
    minSellingPriceKobo: bigint('min_selling_price_kobo', { mode: 'number' }).notNull().default(0),
    priority: integer('priority').notNull().default(100),
    isActive: boolean('is_active').notNull().default(true),
    version: integer('version').notNull().default(1),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).defaultNow().notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('pricing_rules_code_uq').on(table.code),
    index('pricing_rules_scope_active_idx').on(table.scope, table.isActive, table.targetRole),
    check('pricing_rules_fixed_markup_non_negative', sql`${table.fixedMarkupKobo} >= 0`),
    check('pricing_rules_pct_bps_non_negative', sql`${table.percentageMarkupBps} >= 0`),
    check('pricing_rules_min_selling_non_negative', sql`${table.minSellingPriceKobo} >= 0`),
  ],
);

export const pricingHistory = pgTable(
  'pricing_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    dataBundleId: uuid('data_bundle_id').references(() => dataBundles.id, {
      onDelete: 'restrict',
    }),
    pricingRuleId: uuid('pricing_rule_id').references(() => pricingRules.id, {
      onDelete: 'set null',
    }),
    priceType: priceChangeTypeEnum('price_type').notNull(),
    previousPriceKobo: bigint('previous_price_kobo', { mode: 'number' }),
    newPriceKobo: bigint('new_price_kobo', { mode: 'number' }),
    previousMetadata: jsonb('previous_metadata').$type<Record<string, string | number | boolean | null>>(),
    newMetadata: jsonb('new_metadata').$type<Record<string, string | number | boolean | null>>(),
    adminUserId: uuid('admin_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('pricing_history_bundle_created_idx').on(table.dataBundleId, table.createdAt),
    index('pricing_history_admin_created_idx').on(table.adminUserId, table.createdAt),
  ],
);

export const priceBooks = pgTable(
  'price_books',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull(),
    name: varchar('name', { length: 140 }).notNull(),
    targetRole: accountRoleEnum('target_role').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).defaultNow().notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true }),
  },
  (table) => [uniqueIndex('price_books_code_uq').on(table.code)],
);

export const bundlePrices = pgTable(
  'bundle_prices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    priceBookId: uuid('price_book_id')
      .notNull()
      .references(() => priceBooks.id, { onDelete: 'restrict' }),
    dataBundleId: uuid('data_bundle_id')
      .notNull()
      .references(() => dataBundles.id, { onDelete: 'restrict' }),
    sellingPriceKobo: bigint('selling_price_kobo', { mode: 'number' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('bundle_prices_book_bundle_uq').on(table.priceBookId, table.dataBundleId),
    check('bundle_prices_selling_kobo_non_negative', sql`${table.sellingPriceKobo} >= 0`),
  ],
);

export const serviceProviders = pgTable(
  'service_providers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    category: serviceCategoryEnum('category').notNull(),
    code: varchar('code', { length: 64 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    shortName: varchar('short_name', { length: 40 }).notNull(),
    slug: varchar('slug', { length: 64 }).notNull().default(''),
    logoRef: varchar('logo_ref', { length: 160 }),
    brandColorHex: varchar('brand_color_hex', { length: 16 }).notNull().default('#101D3A'),
    isActive: boolean('is_active').notNull().default(true),
    isInMaintenance: boolean('is_in_maintenance').notNull().default(false),
    maintenanceMessage: text('maintenance_message'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('service_providers_code_uq').on(table.code),
    index('service_providers_cat_idx').on(table.category, table.isActive),
    index('service_providers_sort_idx').on(table.sortOrder),
  ],
);

export const serviceProducts = pgTable(
  'service_products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    category: serviceCategoryEnum('category').notNull(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => serviceProviders.id, { onDelete: 'restrict' }),
    sku: varchar('sku', { length: 64 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    productType: serviceProductTypeEnum('product_type').notNull().default('FIXED_PRICE'),
    minAmountKobo: bigint('min_amount_kobo', { mode: 'number' }).notNull().default(0),
    maxAmountKobo: bigint('max_amount_kobo', { mode: 'number' }).notNull().default(0),
    fixedPriceKobo: bigint('fixed_price_kobo', { mode: 'number' }).notNull().default(0),
    customerDiscountPercentBps: integer('customer_discount_percent_bps').notNull().default(0),
    resellerDiscountPercentBps: integer('reseller_discount_percent_bps').notNull().default(0),
    feeKobo: bigint('fee_kobo', { mode: 'number' }).notNull().default(0),
    inputRequirements: jsonb('input_requirements')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    isActive: boolean('is_active').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),
    displayOrder: integer('display_order').notNull().default(0),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('service_products_sku_uq').on(table.sku),
    index('service_products_cat_provider_idx').on(table.category, table.providerId, table.isActive),
    index('service_products_display_order_idx').on(table.displayOrder),
    check('service_products_fixed_price_non_negative', sql`${table.fixedPriceKobo} >= 0`),
    check('service_products_min_amount_non_negative', sql`${table.minAmountKobo} >= 0`),
    check('service_products_max_amount_non_negative', sql`${table.maxAmountKobo} >= 0`),
    check('service_products_fee_non_negative', sql`${table.feeKobo} >= 0`),
  ],
);
