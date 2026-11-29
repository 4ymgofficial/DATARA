# Product Specification — DATARA

> **Brand Configuration:** `DATARA` (*"Your Data. Your Connection. Your Freedom."*) is the platform's public-facing brand identity. All naming, taglines, and support contacts are centralized in `src/config/brand.ts` and can be adjusted in one location.

## 1. Market & Business Scope

- **Initial Geography:** Nigeria (`NG`, `Africa/Lagos` WAT).
- **Initial Currency:** Nigerian Naira (`NGN`, `₦`), represented internally in integer **kobo** (`1 NGN = 100 kobo`).
- **Core Vertical (Phase 01–04):** Mobile data bundles across MTN Nigeria, Airtel Nigeria, Globacom (Glo), and 9mobile.
- **Future Expansion:** Airtime top-ups, electricity tokens, cable TV, and utility bill payments through modular catalogue and supplier abstractions.

## 2. User Roles & Operational Capabilities

### 2.1 Customer (`CUSTOMER`)
- Browse database-driven retail mobile data bundles filtered by network, category, featured flag, and search keywords (`/dashboard/buy-data`).
- Inspect server-authoritative kobo price quotes and Nigerian recipient phone prefix hints ahead of Phase 05 order execution.
- Fund personal NGN wallet via Paystack Test Mode and verify deposits (`/dashboard/wallet`).
- Inspect immutable transaction receipts and ledger balances (`/dashboard/transactions`).

### 2.2 Reseller (`RESELLER`)
- Requires administrator approval (`APPROVED`) and tier assignment (`STANDARD`, `WHOLESALE_PLUS`, `ENTERPRISE`) before accessing wholesale prices.
- Browse wholesale bundle rates, retail benchmarks, and calculated unit margins (`/reseller`, `/reseller/buy-data`).
- Manage downstream customer records directory ahead of Phase 05 wholesale fulfilment (`/reseller/customers`).

### 2.3 Platform Administrator (`ADMIN`)
- Govern customer and reseller accounts, reseller approvals/tiers, and role permissions (`/admin/users`, `/admin/resellers`).
- Manage Nigerian MNOs, maintenance modes, slugs, brand colours, and sort ordering (`/admin/networks`).
- Manage bundle categories, data bundle SKUs, bulk operations, scheduled/promotional pricing, dynamic markup rules, minimum selling floors, and immutable pricing audit history (`/admin/bundles`).
- Manage confidential supplier integration slots and bundle-to-supplier product mappings (`/admin/suppliers`).
- Reconcile Paystack payments, webhook events, and double-entry ledger reports (`/admin/payments`).

## 3. Non-Functional Requirements

- **Correctness:** Integer-kobo monetary storage and integer basis-point markup calculation (`100 bps = 1%`), plus double-entry wallet accounting.
- **Reliability:** Idempotent payment verification, safe non-destructive bundle archival when referenced by historical orders, and deterministic pricing precedence.
- **Security:** Server-side RBAC, encrypted/httpOnly sessions, zero secrets or upstream supplier costs exposed to customer/reseller payloads.
- **Installability:** Progressive Web App (PWA) manifest without caching sensitive authenticated wallet, payment, or reseller pricing responses.
