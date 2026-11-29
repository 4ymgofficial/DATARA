/**
 * Orders, Payments, Wallets, Double-Entry Ledger, Reconciliation, Supplier Transactions & Commissions
 *
 * Financial amounts are stored strictly in integer kobo (BIGINT).
 * Posted ledger transactions and entries are immutable; corrections use reversal entries.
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
import { dataBundles, serviceProducts, suppliers } from './catalogue';
import {
  accountRoleEnum,
  commissionStatusEnum,
  fulfilmentStatusEnum,
  ledgerDirectionEnum,
  networkCodeEnum,
  orderStatusEnum,
  paymentStatusEnum,
  serviceCategoryEnum,
  walletAccountTypeEnum,
} from './enums';

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reference: varchar('reference', { length: 64 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    buyerUserId: uuid('buyer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    buyerRole: accountRoleEnum('buyer_role').notNull(),
    serviceCategory: serviceCategoryEnum('service_category').notNull().default('DATA'),
    dataBundleId: uuid('data_bundle_id').references(() => dataBundles.id, {
      onDelete: 'restrict',
    }),
    serviceProductId: uuid('service_product_id').references(() => serviceProducts.id, {
      onDelete: 'set null',
    }),
    productName: varchar('product_name', { length: 160 }),
    networkCode: networkCodeEnum('network_code'),
    recipientPhone: varchar('recipient_phone', { length: 20 }).notNull(),
    recipientIdentifier: varchar('recipient_identifier', { length: 120 }),
    serviceDetails: jsonb('service_details')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    unitPriceKobo: bigint('unit_price_kobo', { mode: 'number' }).notNull(),
    costPriceKobo: bigint('cost_price_kobo', { mode: 'number' }).notNull(),
    pricingRuleCode: varchar('pricing_rule_code', { length: 64 }),
    pricingVersion: integer('pricing_version'),
    selectedSupplierId: uuid('selected_supplier_id').references(() => suppliers.id, {
      onDelete: 'set null',
    }),
    supplierReference: varchar('supplier_reference', { length: 128 }),
    failureReason: text('failure_reason'),
    isTest: boolean('is_test').notNull().default(true),
    status: orderStatusEnum('status').notNull().default('CREATED'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('orders_reference_uq').on(table.reference),
    uniqueIndex('orders_idempotency_uq').on(table.buyerUserId, table.idempotencyKey),
    index('orders_buyer_created_idx').on(table.buyerUserId, table.createdAt),
    index('orders_status_created_idx').on(table.status, table.createdAt),
    index('orders_supplier_idx').on(table.selectedSupplierId),
    check('orders_unit_price_kobo_non_negative', sql`${table.unitPriceKobo} >= 0`),
    check('orders_cost_price_kobo_non_negative', sql`${table.costPriceKobo} >= 0`),
  ],
);

export const orderEvents = pgTable(
  'order_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    fromStatus: orderStatusEnum('from_status'),
    toStatus: orderStatusEnum('to_status').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorRole: varchar('actor_role', { length: 32 }).notNull().default('SYSTEM'),
    reason: text('reason').notNull(),
    metadata: jsonb('metadata').$type<Record<string, string | number | boolean | null>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('order_events_order_created_idx').on(table.orderId, table.createdAt),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reference: varchar('reference', { length: 80 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    gatewayProvider: varchar('gateway_provider', { length: 32 }).notNull(),
    channel: varchar('channel', { length: 40 }).notNull(),
    purpose: varchar('purpose', { length: 40 }).notNull().default('WALLET_FUNDING'),
    paymentMode: varchar('payment_mode', { length: 16 }).notNull().default('TEST'),
    currency: varchar('currency', { length: 3 }).notNull().default('NGN'),
    amountKobo: bigint('amount_kobo', { mode: 'number' }).notNull(),
    feeKobo: bigint('fee_kobo', { mode: 'number' }).notNull().default(0),
    status: paymentStatusEnum('status').notNull().default('INITIALIZED'),
    gatewayReference: varchar('gateway_reference', { length: 128 }),
    authorizationUrl: text('authorization_url'),
    accessCode: varchar('access_code', { length: 128 }),
    gatewayStatus: varchar('gateway_status', { length: 64 }),
    gatewayResponseMessage: text('gateway_response_message'),
    metadata: jsonb('metadata').$type<Record<string, string | number | boolean | null>>(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    creditedAt: timestamp('credited_at', { withTimezone: true }),
    reversedAt: timestamp('reversed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('payments_reference_uq').on(table.reference),
    uniqueIndex('payments_user_idempotency_uq').on(table.userId, table.idempotencyKey),
    index('payments_user_created_idx').on(table.userId, table.createdAt),
    index('payments_status_created_idx').on(table.status, table.createdAt),
    check('payments_amount_kobo_positive', sql`${table.amountKobo} > 0`),
    check('payments_fee_kobo_non_negative', sql`${table.feeKobo} >= 0`),
  ],
);

export const walletAccounts = pgTable(
  'wallet_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUserId: uuid('owner_user_id').references(() => users.id, { onDelete: 'restrict' }),
    accountType: walletAccountTypeEnum('account_type').notNull(),
    systemKey: varchar('system_key', { length: 120 }),
    currency: varchar('currency', { length: 3 }).notNull().default('NGN'),
    cachedBalanceKobo: bigint('cached_balance_kobo', { mode: 'number' }).notNull().default(0),
    isFrozen: boolean('is_frozen').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('wallet_accounts_owner_idx').on(table.ownerUserId),
    uniqueIndex('wallet_accounts_owner_type_uq').on(table.ownerUserId, table.accountType),
    uniqueIndex('wallet_accounts_system_key_uq').on(table.systemKey),
  ],
);

export const ledgerTransactions = pgTable(
  'ledger_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reference: varchar('reference', { length: 80 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    category: varchar('category', { length: 40 }).notNull(),
    description: text('description').notNull(),
    relatedOrderId: uuid('related_order_id').references(() => orders.id, { onDelete: 'restrict' }),
    relatedPaymentId: uuid('related_payment_id').references(() => payments.id, {
      onDelete: 'restrict',
    }),
    reversalOfTransactionId: uuid('reversal_of_transaction_id'),
    initiatedByUserId: uuid('initiated_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    reason: text('reason'),
    isTest: boolean('is_test').notNull().default(true),
    postedAt: timestamp('posted_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('ledger_tx_reference_uq').on(table.reference),
    uniqueIndex('ledger_tx_idempotency_uq').on(table.idempotencyKey),
    index('ledger_tx_payment_idx').on(table.relatedPaymentId),
    index('ledger_tx_reversal_idx').on(table.reversalOfTransactionId),
  ],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ledgerTransactionId: uuid('ledger_transaction_id')
      .notNull()
      .references(() => ledgerTransactions.id, { onDelete: 'restrict' }),
    walletAccountId: uuid('wallet_account_id')
      .notNull()
      .references(() => walletAccounts.id, { onDelete: 'restrict' }),
    direction: ledgerDirectionEnum('direction').notNull(),
    amountKobo: bigint('amount_kobo', { mode: 'number' }).notNull(),
    balanceAfterKobo: bigint('balance_after_kobo', { mode: 'number' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('ledger_entries_tx_idx').on(table.ledgerTransactionId),
    index('ledger_entries_wallet_idx').on(table.walletAccountId, table.createdAt),
    check('ledger_entries_amount_kobo_positive', sql`${table.amountKobo} > 0`),
  ],
);

export const reconciliationRecords = pgTable(
  'reconciliation_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    runReference: varchar('run_reference', { length: 80 }).notNull(),
    scope: varchar('scope', { length: 40 }).notNull(),
    walletAccountId: uuid('wallet_account_id').references(() => walletAccounts.id, {
      onDelete: 'restrict',
    }),
    cachedBalanceKobo: bigint('cached_balance_kobo', { mode: 'number' }).notNull(),
    ledgerBalanceKobo: bigint('ledger_balance_kobo', { mode: 'number' }).notNull(),
    discrepancyKobo: bigint('discrepancy_kobo', { mode: 'number' }).notNull(),
    checkedPaymentsCount: integer('checked_payments_count').notNull().default(0),
    uncreditedSuccessfulPaymentsCount: integer('uncredited_successful_payments_count')
      .notNull()
      .default(0),
    status: varchar('status', { length: 24 }).notNull(),
    notes: text('notes'),
    triggeredByUserId: uuid('triggered_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('reconciliation_run_ref_uq').on(table.runReference),
    index('reconciliation_status_idx').on(table.status, table.createdAt),
  ],
);

export const fulfilmentAttempts = pgTable(
  'fulfilment_attempts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'restrict' }),
    attemptNumber: integer('attempt_number').notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    externalReference: varchar('external_reference', { length: 128 }),
    status: fulfilmentStatusEnum('status').notNull().default('QUEUED'),
    outcomeCategory: varchar('outcome_category', { length: 32 }),
    responseTimeMs: integer('response_time_ms'),
    failureCode: varchar('failure_code', { length: 64 }),
    failureMessage: text('failure_message'),
    requestedAt: timestamp('requested_at', { withTimezone: true }).defaultNow().notNull(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('fulfilment_attempt_uq').on(table.orderId, table.attemptNumber),
    uniqueIndex('fulfilment_idempotency_uq').on(table.idempotencyKey),
  ],
);

export const resellerCommissions = pgTable(
  'reseller_commissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    resellerUserId: uuid('reseller_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    commissionKobo: bigint('commission_kobo', { mode: 'number' }).notNull(),
    status: commissionStatusEnum('status').notNull().default('PENDING'),
    settledAt: timestamp('settled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('reseller_commissions_order_uq').on(table.orderId),
    index('reseller_commissions_reseller_idx').on(table.resellerUserId, table.createdAt),
    check('reseller_commissions_kobo_non_negative', sql`${table.commissionKobo} >= 0`),
  ],
);

export const webhookEvents = pgTable(
  'webhook_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    provider: varchar('provider', { length: 32 }).notNull(),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    externalEventId: varchar('external_event_id', { length: 128 }).notNull(),
    paymentReference: varchar('payment_reference', { length: 80 }),
    signatureVerified: boolean('signature_verified').notNull().default(false),
    payloadHash: varchar('payload_hash', { length: 128 }).notNull(),
    payloadSummary: jsonb('payload_summary').$type<Record<string, string | number | boolean | null>>(),
    processingStatus: varchar('processing_status', { length: 32 }).notNull().default('RECEIVED'),
    failureReason: text('failure_reason'),
    receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('webhook_provider_event_uq').on(table.provider, table.externalEventId),
    index('webhook_payment_ref_idx').on(table.paymentReference),
  ],
);
