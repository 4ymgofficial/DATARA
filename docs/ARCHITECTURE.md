# System Architecture — DATARA

## 1. Architectural Style: Modular Monolith

DATARA is structured as a **modular monolith** built on Next.js 15 App Router (`strict` TypeScript) and Node.js server-side runtime, targeting GitHub-based collaboration and Vercel deployment.

```text
drizzle/
  migrations/          # Version-controlled PostgreSQL SQL migrations (0000, 0001, 0002)
src/
  app/
    (public)/          # Public marketing & catalogue preview routes
    (auth)/            # Better Auth login, registration & password reset pages
    (customer)/        # Protected Customer portal (/dashboard/*, /dashboard/buy-data, /dashboard/wallet)
    (reseller)/        # Protected Reseller portal (/reseller/*, /reseller/buy-data; requires ADMIN approval)
    (admin)/           # Protected Admin console (/admin/*, /admin/networks, /admin/bundles, /admin/suppliers)
    api/
      auth/            # Better Auth catch-all, capabilities & session-role
      catalogue/       # Networks, retail/reseller catalogue queries, bundle details & server quote API
      wallet/          # Customer wallet summary, Paystack fund init & verify
      webhooks/        # Signature-verified Paystack webhook ingestion
      admin/           # Networks, categories, bundles, bulk ops, pricing rules/history, supplier mappings, payments
      health/          # PostgreSQL, email, Paystack test-mode & Phase 04 catalogue readiness
  services/
    database/          # Pooled postgres-js client, SQL migrator & modular schema/
    catalogue/         # Pure integer pricing engine, public-only cache, and DB catalogue service
    email/             # Transactional email delivery boundary
    payments/          # PaymentGateway, PaystackTestGateway, validator & wallet-funding orchestration
    wallet/            # Pure ledger math + transactional double-entry ledger & reconciliation service
    fulfilment/        # DataFulfilmentProvider interface (Phase 05)
```

## 2. Financial & Ledger Flow (Phase 03)

1. **Initialization (`POST /api/wallet/fund/initialize`):** Validates integer-kobo bounds, enforces `PAYMENT_MODE=test` and `sk_test_` keys, persists an `INITIALIZED` payment with idempotency protection, calls Paystack `/transaction/initialize`, and stores `authorization_url`.
2. **Server Verification & Webhooks:** Both paths verify currency (`NGN`), reference, exact integer kobo amount, and `success` status before invoking `creditWalletFromVerifiedPayment()`.
3. **Atomic Double-Entry Posting (`src/services/wallet/ledger-service.ts`):** Acquires row locks (`FOR UPDATE`), validates `SUM(DEBIT) === SUM(CREDIT)`, writes immutable `ledger_transactions` + `ledger_entries` rows, updates cached balance atomically, marks `payments.credited_at`, and appends an `audit_events` row.

## 3. Catalogue & Dynamic Pricing Architecture (Phase 04)

1. **Database-Driven Catalogue (`src/services/catalogue/catalogue-service.ts`):** Lazily seeds the 4 Nigerian MNOs (`MTN`, `AIRTEL`, `GLO`, `9MOBILE`), system categories (`SME`, `CORPORATE_GIFTING`, `GIFTING`, `DIRECT_DATA`), and default retail/reseller price books idempotently.
2. **Centralized Server Pricing Engine (`src/services/catalogue/pricing-engine.ts`):** Pure deterministic evaluator (`calculateBundlePriceQuote`) supporting `FIXED_KOBO` and `PERCENTAGE_BPS` (integer basis points via `BigInt`), rule precedence (`BUNDLE > NETWORK > GLOBAL` and tier specificity), minimum selling price floors, promotional windows, and network/bundle availability checks.
3. **Public-Only Caching (`src/services/catalogue/catalogue-cache.ts`):** Caches unauthenticated retail catalogue reads with immediate cache epoch invalidation and `revalidateTag('public-catalogue')` on any admin catalogue/network/pricing mutation. Reseller pricing is explicitly never cached across users.
4. **Confidential Supplier Mapping:** `supplier_product_mappings` decouples internal SKUs from upstream supplier product IDs and wholesale costs, strictly gated to `ADMIN` with `admin:manage_suppliers`.
