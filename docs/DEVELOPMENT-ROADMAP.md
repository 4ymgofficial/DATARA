# Development Roadmap — DATARA

## Phase 01 — Project Foundation & Architecture (Completed)
- Centralized configurable brand & Nigerian market configuration (`brand.ts`, `app.ts`).
- Design token system, public marketing pages, portal shells, and PWA foundation.

## Phase 02 — PostgreSQL, Authentication & Role-Based Access Control (Completed)
- Modular 26-table PostgreSQL Drizzle schema with integer-kobo `BIGINT` constraints and SQL migrations.
- Better Auth email/password registration (`CUSTOMER` only), login, logout, session management, rate limiting, and password reset token architecture.
- Server-side RBAC guards, Edge cookie pre-check middleware, Admin reseller governance, and CLI-only initial Admin bootstrap.

## Phase 03 — Wallet System, Paystack Integration & Financial Ledger (Completed)
- Expanded payment lifecycle (`INITIALIZED`, `PENDING`, `SUCCESSFUL`, `FAILED`, `ABANDONED`, `REVERSED`), payment idempotency, and `reconciliation_records` migration (`0001_phase_03_wallet_paystack_ledger.sql`).
- Atomic double-entry financial ledger (`PAYMENT_GATEWAY_CLEARING`, `CUSTOMER_WALLET`, `PLATFORM_REVENUE`) with integer-kobo precision, row locks, reversals, and authorized admin adjustments.
- Paystack **Test Mode** initialization, server-side transaction verification, and HMAC-SHA512 signature-verified webhook deduplication.
- Connected Customer Wallet UI (`/dashboard/wallet`) and Admin Financial Monitor & Reconciliation dashboard (`/admin/payments`).

## Phase 04 — Telecom Data Catalogue, Network Management & Dynamic Pricing Engine (Completed)
- Version-controlled SQL migration (`0002_phase_04_catalogue_pricing.sql`) adding configurable `bundle_categories`, `bundle_pricing_configs`, `pricing_rules`, `pricing_history`, network maintenance metadata, bundle archival/featured controls, and confidential `supplier_product_mappings`.
- Pure integer-kobo server pricing engine (`applyPercentageMarkupBps`, `calculateBundlePriceQuote`) enforcing role isolation, reseller tier gates, promotional schedules, rule precedence, and minimum selling price floors.
- Admin portals for Networks (`/admin/networks`), Bundles/Categories/Pricing Rules/History (`/admin/bundles`), and Confidential Supplier Mappings (`/admin/suppliers`).
- Live database-driven Customer Catalogue (`/dashboard/buy-data`) and Approved Reseller Wholesale Catalogue (`/reseller`, `/reseller/buy-data`).

## Phase 05 — Telecom Supplier Fulfilment, Orders & Reseller Operations (Pending Approval)
- Connect primary and failover Nigerian telecom data supplier adapters.
- Implement idempotent customer and reseller data order checkout, atomic wallet debit, supplier dispatch, and automatic ledger reversal on confirmed supplier failure.
- Live downstream reseller customer records, commission settlement, and production Paystack live-mode hardening checklist.
