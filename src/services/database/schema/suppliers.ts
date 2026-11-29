/**
 * Phase 05 Supplier Infrastructure Tables
 *
 * Encrypted supplier credentials, routing policies, routing decisions,
 * health telemetry, unknown-transaction reconciliation, and background jobs.
 */

import { sql } from 'drizzle-orm';
import {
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
import { dataBundles, suppliers } from './catalogue';
import { fulfilmentAttempts, orders } from './commerce';
import {
  networkCodeEnum,
  routingStrategyEnum,
  supplierConnectionStatusEnum,
  supplierJobStatusEnum,
  supplierJobTypeEnum,
  supplierReconciliationStatusEnum,
} from './enums';

export const supplierCredentials = pgTable(
  'supplier_credentials',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'cascade' }),
    keyName: varchar('key_name', { length: 64 }).notNull(),
    encryptedValue: text('encrypted_value').notNull(),
    keyFingerprint: varchar('key_fingerprint', { length: 32 }).notNull(),
    keyVersion: integer('key_version').notNull().default(1),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('supplier_credentials_supplier_key_uq').on(table.supplierId, table.keyName),
    index('supplier_credentials_supplier_idx').on(table.supplierId),
  ],
);

export const routingPolicies = pgTable(
  'routing_policies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull(),
    strategy: routingStrategyEnum('strategy').notNull().default('BALANCED'),
    circuitFailureThreshold: integer('circuit_failure_threshold').notNull().default(5),
    circuitTimeoutThreshold: integer('circuit_timeout_threshold').notNull().default(3),
    circuitCooldownSeconds: integer('circuit_cooldown_seconds').notNull().default(120),
    halfOpenMaxProbes: integer('half_open_max_probes').notNull().default(2),
    isActive: boolean('is_active').notNull().default(true),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('routing_policies_code_uq').on(table.code),
    check('routing_failure_threshold_positive', sql`${table.circuitFailureThreshold} >= 1`),
    check('routing_timeout_threshold_positive', sql`${table.circuitTimeoutThreshold} >= 1`),
    check('routing_cooldown_positive', sql`${table.circuitCooldownSeconds} >= 10`),
    check('routing_half_open_probes_positive', sql`${table.halfOpenMaxProbes} >= 1`),
  ],
);

export const supplierRoutingDecisions = pgTable(
  'supplier_routing_decisions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    dataBundleId: uuid('data_bundle_id')
      .notNull()
      .references(() => dataBundles.id, { onDelete: 'restrict' }),
    networkCode: networkCodeEnum('network_code').notNull(),
    strategy: routingStrategyEnum('strategy').notNull(),
    selectedSupplierId: uuid('selected_supplier_id').references(() => suppliers.id, {
      onDelete: 'set null',
    }),
    selectionReason: text('selection_reason').notNull(),
    candidatesEvaluated: integer('candidates_evaluated').notNull().default(0),
    rejectedCandidates: jsonb('rejected_candidates')
      .$type<Array<{ supplierId: string; supplierCode: string; reason: string }>>()
      .notNull()
      .default([]),
    isSimulation: boolean('is_simulation').notNull().default(true),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('supplier_routing_decisions_bundle_idx').on(table.dataBundleId, table.createdAt),
    index('supplier_routing_decisions_supplier_idx').on(table.selectedSupplierId, table.createdAt),
    check('routing_candidates_non_negative', sql`${table.candidatesEvaluated} >= 0`),
  ],
);

export const supplierHealthLogs = pgTable(
  'supplier_health_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'cascade' }),
    checkType: varchar('check_type', { length: 32 }).notNull(),
    connectionStatus: supplierConnectionStatusEnum('connection_status').notNull(),
    responseTimeMs: integer('response_time_ms'),
    httpStatus: integer('http_status'),
    errorCode: varchar('error_code', { length: 64 }),
    message: text('message').notNull(),
    checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('supplier_health_logs_supplier_idx').on(table.supplierId, table.checkedAt),
  ],
);

export const supplierReconciliationCases = pgTable(
  'supplier_reconciliation_cases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    fulfilmentAttemptId: uuid('fulfilment_attempt_id').references(() => fulfilmentAttempts.id, {
      onDelete: 'set null',
    }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'restrict' }),
    internalReference: varchar('internal_reference', { length: 80 }).notNull(),
    supplierReference: varchar('supplier_reference', { length: 128 }),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    outcome: varchar('outcome', { length: 32 }).notNull().default('UNKNOWN'),
    reconciliationStatus: supplierReconciliationStatusEnum('reconciliation_status')
      .notNull()
      .default('PENDING_QUERY'),
    queryAttempts: integer('query_attempts').notNull().default(0),
    maxQueryAttempts: integer('max_query_attempts').notNull().default(5),
    nextQueryAt: timestamp('next_query_at', { withTimezone: true }),
    lastQueriedAt: timestamp('last_queried_at', { withTimezone: true }),
    lastProviderMessage: text('last_provider_message'),
    resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    resolutionNote: text('resolution_note'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('supplier_recon_idempotency_uq').on(table.idempotencyKey),
    index('supplier_recon_status_idx').on(table.reconciliationStatus, table.nextQueryAt),
    index('supplier_recon_supplier_idx').on(table.supplierId, table.createdAt),
    check('supplier_recon_query_attempts_non_negative', sql`${table.queryAttempts} >= 0`),
    check('supplier_recon_max_attempts_positive', sql`${table.maxQueryAttempts} >= 1`),
  ],
);

export const supplierBackgroundJobs = pgTable(
  'supplier_background_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobType: supplierJobTypeEnum('job_type').notNull(),
    supplierId: uuid('supplier_id').references(() => suppliers.id, { onDelete: 'cascade' }),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    status: supplierJobStatusEnum('status').notNull().default('QUEUED'),
    attemptCount: integer('attempt_count').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(4),
    nextRunAt: timestamp('next_run_at', { withTimezone: true }).defaultNow().notNull(),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    lastError: text('last_error'),
    resultSummary: jsonb('result_summary').$type<Record<string, string | number | boolean | null>>(),
    triggeredByUserId: uuid('triggered_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('supplier_jobs_idempotency_uq').on(table.idempotencyKey),
    index('supplier_jobs_status_next_idx').on(table.status, table.nextRunAt),
    check('supplier_jobs_attempt_non_negative', sql`${table.attemptCount} >= 0`),
    check('supplier_jobs_max_attempts_positive', sql`${table.maxAttempts} >= 1`),
  ],
);
