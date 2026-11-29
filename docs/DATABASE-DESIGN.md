# Database Design — DATARA

## 1. Core Principles

- **Primary Database:** PostgreSQL (`postgres-js` + Drizzle ORM in `src/services/database/schema/`).
- **Migrations Strategy:** Version-controlled SQL migrations in `drizzle/migrations/`:
  - `0000_phase_02_initial_schema.sql` (26 core auth, RBAC, profile, catalogue, ledger & ops tables)
  - `0001_phase_03_wallet_paystack_ledger.sql` (payment lifecycle expansion, idempotency constraints, `wallet_accounts.system_key`, `ledger_transactions` reversal links, `ledger_entries.balance_after_kobo`, `webhook_events` summary/reference fields, `reconciliation_records`)
  - `0002_phase_04_catalogue_pricing.sql` (extended `networks`, `data_bundles`, `supplier_product_mappings`, `orders` pricing snapshot columns, plus `bundle_categories`, `bundle_pricing_configs`, `pricing_rules`, `pricing_history`)
- **Monetary Precision:** All monetary columns use PostgreSQL `BIGINT` storing integer **kobo** (`1 NGN = 100 kobo`) with SQL `CHECK` constraints prohibiting negative pricing or positive-amount violations. Floating-point SQL column types (`real`, `double precision`, `float`) are prohibited.
- **Immutability:** `ledger_transactions`, `ledger_entries`, and `pricing_history` are append-only audit trails.

## 2. Phase 03 Financial Entity Summary

- **`wallet_accounts`:** Stores user wallets (`CUSTOMER_WALLET`, `RESELLER_WALLET`) and system clearing/revenue accounts (`PAYMENT_GATEWAY_CLEARING`, `PLATFORM_REVENUE`, `SUPPLIER_CLEARING`) uniquely keyed by `system_key`.
- **`payments`:** Tracks `INITIALIZED -> PENDING -> SUCCESSFUL | FAILED | ABANDONED`, and `SUCCESSFUL -> REVERSED`. Enforces unique `reference`, unique `(user_id, idempotency_key)`, `payment_mode`, and `credited_at` / `reversed_at` timestamps.
- **`ledger_transactions` & `ledger_entries`:** Immutable double-entry headers and balanced `DEBIT`/`CREDIT` lines with `balance_after_kobo`.
- **`webhook_events` & `reconciliation_records`:** Idempotent Paystack webhook logs and wallet-to-ledger reconciliation audits.

## 3. Phase 04 Catalogue, Pricing & Supplier Mapping Entities

- **`networks`:** Stores `code` (`MTN`, `AIRTEL`, `GLO`, `9MOBILE`), `slug`, `display_name`, `logo_ref`, `brand_color_hex`, `is_active`, `is_in_maintenance`, `maintenance_message`, and `sort_order`.
- **`bundle_categories`:** Configurable categories (`SME`, `CORPORATE_GIFTING`, `GIFTING`, `DIRECT_DATA`, plus custom admin-defined categories).
- **`data_bundles`:** Product SKUs linked to `networks` with `category`, `allowance_mb`, `validity_days`, `validity_label`, `description`, `is_active`, `is_archived`, `is_featured`, and `display_order`.
- **`bundle_pricing_configs`:** Versioned kobo pricing configurations (`customer_price_kobo`, `reseller_price_kobo`, promotional prices & windows, `min_reseller_tier`, `min_selling_price_kobo`, `effective_from`/`effective_to`).
- **`pricing_rules`:** Dynamic margin/markup rules scoped to `GLOBAL`, `NETWORK`, or `BUNDLE`, targeting `CUSTOMER` or `RESELLER` (with optional tier), using `FIXED_KOBO` or `PERCENTAGE_BPS` and floor enforcement.
- **`pricing_history`:** Immutable audit log capturing `price_type`, `previous_price_kobo`, `new_price_kobo`, metadata snapshots, `admin_user_id`, and `reason`.
- **`supplier_product_mappings`:** Admin-only link between `suppliers` and `data_bundles` with nullable `supplier_cost_kobo`, `external_product_code`, `supplier_availability_status`, and `mapping_status`.
