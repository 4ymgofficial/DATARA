import { bigint, boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { dataBundles } from './catalogue';
import { orders } from './commerce';

export const resellerStorefronts = pgTable('reseller_storefronts', {
  id: uuid('id').defaultRandom().primaryKey(),
  resellerUserId: uuid('reseller_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  slug: varchar('slug', { length: 48 }).notNull(),
  storeName: varchar('store_name', { length: 120 }).notNull(),
  description: varchar('description', { length: 280 }).notNull().default(''),
  contactEmail: varchar('contact_email', { length: 255 }),
  contactPhone: varchar('contact_phone', { length: 20 }),
  theme: varchar('theme', { length: 20 }).notNull().default('DATARA'),
  isPublished: boolean('is_published').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [uniqueIndex('reseller_storefronts_owner_uq').on(table.resellerUserId), uniqueIndex('reseller_storefronts_slug_uq').on(table.slug)]);

export const resellerPurchaseLinks = pgTable('reseller_purchase_links', {
  id: uuid('id').defaultRandom().primaryKey(),
  resellerUserId: uuid('reseller_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  bundleId: uuid('bundle_id').notNull().references(() => dataBundles.id, { onDelete: 'restrict' }),
  tokenHash: varchar('token_hash', { length: 64 }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [uniqueIndex('reseller_purchase_links_token_uq').on(table.tokenHash), index('reseller_purchase_links_owner_idx').on(table.resellerUserId, table.createdAt)]);

export const businessAccounts = pgTable('business_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerUserId: uuid('owner_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  businessName: varchar('business_name', { length: 160 }).notNull(),
  contactEmail: varchar('contact_email', { length: 255 }).notNull(),
  contactPhone: varchar('contact_phone', { length: 20 }).notNull(),
  status: varchar('status', { length: 20 }).notNull().default('ACTIVE'),
  dailyLimitKobo: bigint('daily_limit_kobo', { mode: 'number' }).notNull().default(0),
  transactionLimitKobo: bigint('transaction_limit_kobo', { mode: 'number' }).notNull().default(0),
  approvalLimitKobo: bigint('approval_limit_kobo', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [uniqueIndex('business_accounts_owner_uq').on(table.ownerUserId), index('business_accounts_status_idx').on(table.status)]);

export const businessMembers = pgTable('business_members', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').notNull().references(() => businessAccounts.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  role: varchar('role', { length: 20 }).notNull(),
  invitedByUserId: uuid('invited_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [uniqueIndex('business_members_business_user_uq').on(table.businessId, table.userId), index('business_members_user_idx').on(table.userId, table.businessId)]);

export const businessBeneficiaries = pgTable('business_beneficiaries', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').notNull().references(() => businessAccounts.id, { onDelete: 'cascade' }),
  displayName: varchar('display_name', { length: 120 }).notNull(),
  phone: varchar('phone', { length: 20 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdByUserId: uuid('created_by_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [uniqueIndex('business_beneficiaries_phone_uq').on(table.businessId, table.phone), index('business_beneficiaries_business_idx').on(table.businessId, table.isActive)]);

export const businessPurchaseBatches = pgTable('business_purchase_batches', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').notNull().references(() => businessAccounts.id, { onDelete: 'restrict' }),
  createdByUserId: uuid('created_by_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  bundleId: uuid('bundle_id').notNull().references(() => dataBundles.id, { onDelete: 'restrict' }),
  idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
  status: varchar('status', { length: 24 }).notNull().default('PROCESSING'),
  totalCount: integer('total_count').notNull(),
  succeededCount: integer('succeeded_count').notNull().default(0),
  failedCount: integer('failed_count').notNull().default(0),
  totalCostKobo: bigint('total_cost_kobo', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
}, (table) => [uniqueIndex('business_batches_idempotency_uq').on(table.businessId, table.idempotencyKey), index('business_batches_business_created_idx').on(table.businessId, table.createdAt)]);

export const businessPurchaseBatchItems = pgTable('business_purchase_batch_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  batchId: uuid('batch_id').notNull().references(() => businessPurchaseBatches.id, { onDelete: 'cascade' }),
  beneficiaryId: uuid('beneficiary_id').references(() => businessBeneficiaries.id, { onDelete: 'set null' }),
  recipientPhone: varchar('recipient_phone', { length: 20 }).notNull(),
  orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 24 }).notNull().default('PENDING'),
  failureCode: varchar('failure_code', { length: 40 }),
  failureMessage: varchar('failure_message', { length: 240 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [uniqueIndex('business_batch_item_recipient_uq').on(table.batchId, table.recipientPhone), index('business_batch_items_batch_idx').on(table.batchId, table.createdAt)]);

export const referralCampaigns = pgTable('referral_campaigns', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  status: varchar('status', { length: 20 }).notNull().default('DRAFT'),
  rewardType: varchar('reward_type', { length: 24 }).notNull().default('WALLET_CREDIT'),
  rewardAmountKobo: bigint('reward_amount_kobo', { mode: 'number' }).notNull().default(0),
  qualifyingSpendKobo: bigint('qualifying_spend_kobo', { mode: 'number' }).notNull().default(0),
  startsAt: timestamp('starts_at', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  createdByUserId: uuid('created_by_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index('referral_campaigns_status_idx').on(table.status, table.startsAt, table.endsAt)]);

export const referralCodes = pgTable('referral_codes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  code: varchar('code', { length: 20 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [uniqueIndex('referral_codes_user_uq').on(table.userId), uniqueIndex('referral_codes_code_uq').on(table.code)]);

export const referrals = pgTable('referrals', {
  id: uuid('id').defaultRandom().primaryKey(),
  campaignId: uuid('campaign_id').references(() => referralCampaigns.id, { onDelete: 'set null' }),
  referralCodeId: uuid('referral_code_id').notNull().references(() => referralCodes.id, { onDelete: 'restrict' }),
  referrerUserId: uuid('referrer_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  referredUserId: uuid('referred_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  qualifyingOrderId: uuid('qualifying_order_id').references(() => orders.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 20 }).notNull().default('REGISTERED'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  qualifiedAt: timestamp('qualified_at', { withTimezone: true }),
}, (table) => [uniqueIndex('referrals_referred_user_uq').on(table.referredUserId), uniqueIndex('referrals_order_uq').on(table.qualifyingOrderId), index('referrals_referrer_idx').on(table.referrerUserId, table.createdAt)]);

export const referralRewards = pgTable('referral_rewards', {
  id: uuid('id').defaultRandom().primaryKey(),
  referralId: uuid('referral_id').notNull().references(() => referrals.id, { onDelete: 'restrict' }),
  recipientUserId: uuid('recipient_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  rewardType: varchar('reward_type', { length: 24 }).notNull(),
  amountKobo: bigint('amount_kobo', { mode: 'number' }).notNull().default(0),
  ledgerTransactionId: uuid('ledger_transaction_id'),
  status: varchar('status', { length: 20 }).notNull().default('PENDING'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [uniqueIndex('referral_rewards_referral_uq').on(table.referralId), index('referral_rewards_user_idx').on(table.recipientUserId, table.createdAt)]);

export const platformAuditMetadata = pgTable('platform_audit_metadata', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  action: varchar('action', { length: 100 }).notNull(),
  resourceType: varchar('resource_type', { length: 60 }).notNull(),
  resourceId: varchar('resource_id', { length: 120 }).notNull(),
  metadata: jsonb('metadata').$type<Record<string, string | number | boolean | null>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index('platform_audit_metadata_actor_idx').on(table.actorUserId, table.createdAt)]);
