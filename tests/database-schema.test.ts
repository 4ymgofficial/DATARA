/**
 * Phase 02–06 PostgreSQL Drizzle Schema & Migration Consistency Tests
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as schema from '../src/services/database/schema';
import {
  DatabaseNotConfiguredError,
  getDatabaseHealth,
  getDb,
  isDatabaseConfigured,
} from '../src/services/database/client';

const EXPECTED_TABLES = [
  'users',
  'auth_sessions',
  'auth_accounts',
  'auth_verifications',
  'auth_rate_limits',
  'role_assignments',
  'role_permissions',
  'customer_profiles',
  'reseller_profiles',
  'networks',
  'data_bundles',
  'suppliers',
  'supplier_product_mappings',
  'price_books',
  'bundle_prices',
  'orders',
  'payments',
  'wallet_accounts',
  'ledger_transactions',
  'ledger_entries',
  'fulfilment_attempts',
  'reseller_commissions',
  'webhook_events',
  'notifications',
  'support_tickets',
  'audit_events',
] as const;

test('Drizzle schema exports all required Phase 02-06 domain tables', () => {
  assert.ok(schema.users);
  assert.ok(schema.authSessions);
  assert.ok(schema.authAccounts);
  assert.ok(schema.authVerifications);
  assert.ok(schema.customerProfiles);
  assert.ok(schema.resellerProfiles);
  assert.ok(schema.roleAssignments);
  assert.ok(schema.rolePermissions);
  assert.ok(schema.networks);
  assert.ok(schema.dataBundles);
  assert.ok(schema.orders);
  assert.ok(schema.orderEvents);
  assert.ok(schema.payments);
  assert.ok(schema.walletAccounts);
  assert.ok(schema.ledgerTransactions);
  assert.ok(schema.ledgerEntries);
  assert.ok(schema.suppliers);
  assert.ok(schema.supplierCredentials);
  assert.ok(schema.supplierProductMappings);
  assert.ok(schema.routingPolicies);
  assert.ok(schema.supplierRoutingDecisions);
  assert.ok(schema.supplierReconciliationCases);
  assert.ok(schema.supplierBackgroundJobs);
  assert.ok(schema.fulfilmentAttempts);
  assert.ok(schema.resellerCommissions);
  assert.ok(schema.bundleCategories);
  assert.ok(schema.bundlePricingConfigs);
  assert.ok(schema.pricingRules);
  assert.ok(schema.pricingHistory);
  assert.ok(schema.reconciliationRecords);
  assert.ok(schema.notifications);
  assert.ok(schema.supportTickets);
  assert.ok(schema.auditEvents);
  assert.ok(schema.betterAuthDrizzleSchema.user);
  assert.ok(schema.betterAuthDrizzleSchema.session);
  assert.ok(schema.betterAuthDrizzleSchema.account);
  assert.ok(schema.betterAuthDrizzleSchema.verification);
});

test('Version-controlled SQL migrations match schema tables, Phase 05-06 additions, and kobo constraints', () => {
  const migrationPath = path.join(
    process.cwd(),
    'drizzle',
    'migrations',
    '0000_phase_02_initial_schema.sql',
  );
  const phase03MigrationPath = path.join(
    process.cwd(),
    'drizzle',
    'migrations',
    '0001_phase_03_wallet_paystack_ledger.sql',
  );
  const phase04MigrationPath = path.join(
    process.cwd(),
    'drizzle',
    'migrations',
    '0002_phase_04_catalogue_pricing.sql',
  );
  const phase05MigrationPath = path.join(
    process.cwd(),
    'drizzle',
    'migrations',
    '0003_phase_05_suppliers_routing.sql',
  );
  const phase06MigrationPath = path.join(
    process.cwd(),
    'drizzle',
    'migrations',
    '0004_phase_06_orders_fulfilment.sql',
  );

  assert.equal(fs.existsSync(migrationPath), true, 'Expected Phase 02 SQL migration file to exist');
  assert.equal(fs.existsSync(phase03MigrationPath), true, 'Expected Phase 03 SQL migration file to exist');
  assert.equal(fs.existsSync(phase04MigrationPath), true, 'Expected Phase 04 SQL migration file to exist');
  assert.equal(fs.existsSync(phase05MigrationPath), true, 'Expected Phase 05 SQL migration file to exist');
  assert.equal(fs.existsSync(phase06MigrationPath), true, 'Expected Phase 06 SQL migration file to exist');

  const sql = fs.readFileSync(migrationPath, 'utf8');
  const sqlPhase03 = fs.readFileSync(phase03MigrationPath, 'utf8');
  const sqlPhase04 = fs.readFileSync(phase04MigrationPath, 'utf8');
  const sqlPhase05 = fs.readFileSync(phase05MigrationPath, 'utf8');
  const sqlPhase06 = fs.readFileSync(phase06MigrationPath, 'utf8');

  for (const table of EXPECTED_TABLES) {
    assert.match(sql, new RegExp(`CREATE TABLE "${table}"`, 'i'));
  }
  assert.match(sqlPhase03, /CREATE TABLE "reconciliation_records"/i);
  assert.match(sqlPhase03, /payments_user_idempotency_uq/i);
  assert.match(sqlPhase03, /wallet_accounts_system_key_uq/i);

  // Phase 04 catalogue, pricing & supplier mapping tables and constraints
  assert.match(sqlPhase04, /CREATE TABLE "bundle_categories"/i);
  assert.match(sqlPhase04, /CREATE TABLE "bundle_pricing_configs"/i);
  assert.match(sqlPhase04, /CREATE TABLE "pricing_rules"/i);
  assert.match(sqlPhase04, /CREATE TABLE "pricing_history"/i);
  assert.match(sqlPhase04, /bundle_pricing_customer_non_negative/i);
  assert.match(sqlPhase04, /bundle_pricing_reseller_non_negative/i);
  assert.match(sqlPhase04, /bundle_pricing_min_selling_non_negative/i);
  assert.match(sqlPhase04, /pricing_rules_fixed_markup_non_negative/i);
  assert.match(sqlPhase04, /supplier_cost_kobo_non_negative/i);

  // Phase 05 supplier routing, credentials & reconciliation tables
  assert.match(sqlPhase05, /CREATE TABLE (?:IF NOT EXISTS )?"supplier_credentials"/i);
  assert.match(sqlPhase05, /CREATE TABLE (?:IF NOT EXISTS )?"routing_policies"/i);
  assert.match(sqlPhase05, /CREATE TABLE (?:IF NOT EXISTS )?"supplier_routing_decisions"/i);
  assert.match(sqlPhase05, /CREATE TABLE (?:IF NOT EXISTS )?"supplier_reconciliation_cases"/i);
  assert.match(sqlPhase05, /CREATE TABLE (?:IF NOT EXISTS )?"supplier_background_jobs"/i);

  // Phase 06 orders lifecycle columns, indexes & order_events table
  assert.match(sqlPhase06, /CREATE TABLE IF NOT EXISTS "order_events"/i);
  assert.match(sqlPhase06, /"selected_supplier_id"/i);
  assert.match(sqlPhase06, /"supplier_reference"/i);
  assert.match(sqlPhase06, /"failure_reason"/i);
  assert.match(sqlPhase06, /"is_test"/i);
  assert.match(sqlPhase06, /"orders_status_created_idx"/i);
  assert.match(sqlPhase06, /"order_events_order_created_idx"/i);

  // Enforce integer kobo (bigint) and prohibit floating-point types
  assert.match(sql, /"cached_balance_kobo"\s+bigint/i);
  assert.match(sql, /"amount_kobo"\s+bigint/i);
  assert.match(sqlPhase04, /"customer_price_kobo"\s+bigint/i);
  assert.match(sqlPhase04, /"reseller_price_kobo"\s+bigint/i);
  assert.equal(/\b(real|double precision|float)\b/i.test(sql), false);
  assert.equal(/\b(real|double precision|float)\b/i.test(sqlPhase03), false);
  assert.equal(/\b(real|double precision|float)\b/i.test(sqlPhase04), false);
  assert.equal(/\b(real|double precision|float)\b/i.test(sqlPhase05), false);
  assert.equal(/\b(real|double precision|float)\b/i.test(sqlPhase06), false);

  // Enforce non-negative / positive monetary check constraints
  assert.match(sql, /payments_amount_kobo_positive/i);
  assert.match(sql, /ledger_entries_amount_kobo_positive/i);
  assert.match(sql, /orders_unit_price_kobo_non_negative/i);
});

test('Database client fails gracefully without DATABASE_URL', () => {
  const prevDbUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    assert.equal(isDatabaseConfigured(), false);
    const health = getDatabaseHealth();
    assert.equal(health.configured, false);
    assert.equal(health.reachable, false);
    assert.throws(() => getDb(), DatabaseNotConfiguredError);
  } finally {
    if (prevDbUrl !== undefined) {
      process.env.DATABASE_URL = prevDbUrl;
    }
  }
});
