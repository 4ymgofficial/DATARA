# DATARA — Phase 04 (Telecom Data Catalogue, Network Management & Dynamic Pricing Engine)

**DATARA** (*"Your Data. Your Connection. Your Freedom."*) is a Nigerian digital connectivity and data services platform engineered for retail mobile data sales, NGN wallet commerce, and wholesale reseller operations.

> **Current Phase Scope (Phase 04):** Database-driven Nigerian telecom network management (MTN, Airtel, Glo, 9mobile), configurable bundle categories, data bundle CRUD & safe archival, server-authoritative dynamic pricing engine (`BIGINT` kobo + integer basis points), promotional & scheduled pricing windows, immutable pricing history audit logs, confidential admin supplier product mapping, and Role-based Customer/Reseller/Admin catalogue interfaces. Actual telecom supplier API calls, wallet debits for bundle orders, and live production payments remain strictly deferred to Phase 05+.

## Technology Stack

- **Framework:** Next.js 15 (App Router) + React 19
- **Language:** TypeScript (`strict: true`)
- **Database & ORM:** PostgreSQL (`postgres-js`) + Drizzle ORM (`drizzle-kit` SQL migrations)
- **Authentication:** Better Auth (`better-auth` + `@better-auth/drizzle-adapter`)
- **Payments (Test Mode):** Paystack REST API + HMAC-SHA512 webhooks behind `PaymentGateway`
- **Pricing Engine:** Pure integer-kobo server evaluation (`applyPercentageMarkupBps`, `calculateBundlePriceQuote`)
- **Validation:** Zod (`src/lib/validation/schemas.ts`)
- **Styling & Icons:** Tailwind CSS v4 + Lucide React

---

## Setup & Local Execution Guide

### 1. Obtain a PostgreSQL Database & Configure `DATABASE_URL`
Provision PostgreSQL 15+ (local Docker or managed Neon/Supabase/Cloud SQL/RDS) and configure `.env.local`:
```bash
cp .env.example .env.local
```
Set `DATABASE_URL`, `BETTER_AUTH_SECRET` (`openssl rand -hex 32`), and base URLs (`BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `APP_URL`).

### 2. Run SQL Migrations
Apply all version-controlled SQL migrations in `drizzle/migrations/` (`0000_phase_02_initial_schema.sql`, `0001_phase_03_wallet_paystack_ledger.sql`, and `0002_phase_04_catalogue_pricing.sql`):
```bash
npm run db:migrate
```
*(If you modify `src/services/database/schema/*`, generate a new migration with `npm run db:generate`.)*

### 3. Configure Paystack Test Account & Environment Variables
Create a Paystack account and copy your **Test** keys from **Settings -> API Keys & Webhooks** (only `sk_test_...` and `pk_test_...` keys are accepted; live keys and `PAYMENT_MODE=live` are rejected):
```env
PAYMENT_MODE="test"
PAYSTACK_BASE_URL="https://api.paystack.co"
PAYSTACK_SECRET_KEY="sk_test_..."
PAYSTACK_PUBLIC_KEY="pk_test_..."
PAYSTACK_WEBHOOK_SECRET="" # Optional override; defaults to PAYSTACK_SECRET_KEY per Paystack docs
```

### 4. Phase 04 Catalogue & Dynamic Pricing Highlights
1. **Networks (`/admin/networks`):** Manage MTN, Airtel, Glo, and 9mobile display names, slugs, brand colours, sort order, active status, and maintenance mode notices.
2. **Bundles, Categories & Pricing (`/admin/bundles`):** Create/edit/archive bundles, define custom categories (`SME`, `CORPORATE_GIFTING`, `GIFTING`, `DIRECT_DATA`, custom), configure retail/reseller/promotional prices and minimum selling price floors, manage `GLOBAL` / `NETWORK` / `BUNDLE` markup rules (`FIXED_KOBO` or `PERCENTAGE_BPS`), and review immutable `pricing_history` records.
3. **Confidential Supplier Mapping (`/admin/suppliers`):** Admin-only mapping of internal bundle SKUs to external supplier product IDs with nullable known costs (`supplier_cost_kobo`), availability status, and mapping verification state. Never exposed to customers or resellers.
4. **Customer & Reseller Catalogues (`/dashboard/buy-data`, `/reseller/buy-data`):** Role-isolated, server-quoted catalogues with network/category/search filters and honest pre-fulfilment preview notices. Public catalogue caching (`public-catalogue`) invalidates immediately on any admin update and never caches reseller-specific tiers across users.

### 5. Bootstrap Initial Admin & Run Verification
```bash
# Bootstrap first ADMIN via CLI:
ADMIN_BOOTSTRAP_SECRET="$(openssl rand -hex 24)" \
ADMIN_BOOTSTRAP_EMAIL="admin@yourdomain.ng" \
ADMIN_BOOTSTRAP_NAME="Platform Administrator" \
ADMIN_BOOTSTRAP_PASSWORD="YourStrongPassword123" \
npm run auth:bootstrap-admin

# Run development server, tests, typecheck, lint & production build:
npm run dev
npm test
npm run typecheck
npm run lint
npm run build
```

### 6. Remaining Before Production Activation
- Provision managed PostgreSQL with SSL and backups.
- Complete Phase 05 (live telecom supplier integrations, atomic wallet debit & order fulfilment, automatic supplier failover/refunds).
- Switch to live Paystack mode only after full compliance, reconciliation, and security hardening review.
