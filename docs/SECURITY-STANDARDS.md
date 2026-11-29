# Security Standards — DATARA

## 1. Identity, Sessions & Authorization (Phase 02)

- **Password Policy & Hashing:** Minimum 10 characters with uppercase, lowercase, and numeric complexity, hashed server-side via Better Auth (`better-auth/crypto`).
- **Session Cookies & Guards:** `HttpOnly` cookies (`SameSite=None; Secure; Partitioned` over HTTPS/iframe origins, `SameSite=Lax` on local HTTP) verified against PostgreSQL `users`, `role_assignments`, and `auth_sessions` on every protected layout and API handler.
- **Role Isolation & IDOR Protection:** `requireCustomerApi()`, `requireResellerApi()`, `requireAdminApi()`, `requirePermission()`, and `assertResourceOwnerOrAdmin()` block cross-role and cross-user access.

## 2. Financial & Payment Gateway Integrity (Phase 03)

- **Test Mode Enforcement:** `getPaystackRuntimeConfig()` strictly rejects `PAYMENT_MODE=live`, `sk_live_...`, and `pk_live_...` keys during pre-production phases.
- **Zero Secret Leakage:** `PAYSTACK_SECRET_KEY` and `PAYSTACK_WEBHOOK_SECRET` stay strictly server-side without `NEXT_PUBLIC_` prefixes and are never logged or returned in API responses.
- **Never Trust Browser Redirects:** Callback URLs (`/dashboard/wallet?reference=...`) only trigger a server-side `POST /api/wallet/fund/verify` call against Paystack's `/transaction/verify/:reference` API.
- **HMAC-SHA512 Webhook Authentication:** `POST /api/webhooks/paystack` verifies `x-paystack-signature` using `crypto.createHmac('sha512', ...)` and `crypto.timingSafeEqual`, rejecting invalid signatures with `HTTP 401` and deduplicating deliveries via `webhook_events`.
- **Atomic Double-Entry Locking & Auditability:** All wallet balance changes execute inside PostgreSQL transactions using `FOR UPDATE` row locks, integer-kobo math, immutable `ledger_transactions`/`ledger_entries`, and `audit_events` logging.

## 3. Catalogue, Pricing & Supplier Confidentiality (Phase 04)

- **Server-Authoritative Pricing:** Client-submitted bundle prices, totals, or markups are never trusted. `POST /api/catalogue/quote` and catalogue views compute prices exclusively on the server via `calculateBundlePriceQuote()` in integer kobo.
- **Reseller Wholesale Isolation:** Wholesale prices require an authenticated `RESELLER` session with `status === 'ACTIVE'`, `resellerApprovalStatus === 'APPROVED'`, and qualifying `resellerTier`. Pending or suspended resellers cannot access `/api/catalogue/bundles?scope=reseller` or `/reseller/buy-data`.
- **Cache Safety:** Only public retail catalogue data is cached in memory (`getOrSetPublicCatalogueCache`). Reseller wholesale catalogues include `Cache-Control: private, no-store, max-age=0` and are never shared across users.
- **Confidential Supplier Costs:** Upstream supplier wholesale costs (`supplier_cost_kobo`) and external supplier product codes (`external_product_code`) are strictly isolated to `/api/admin/supplier-mappings` (`requireAdminApi` + `admin:manage_suppliers`) and never included in customer, reseller, or public DTOs.
- **Admin Audit Trails & Confirmations:** Every network change, category addition, bundle creation/edit/archival, bulk action (requiring `confirmed: true`), pricing update, pricing rule edit, and supplier mapping change writes an `audit_events` row and (for pricing) an immutable `pricing_history` row.
