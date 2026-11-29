# Phase 06: Background Workers & Scheduled Queue Execution

## Overview

DATARA runs in Next.js App Router (serverless/stateless HTTP request lifecycle by default). Asynchronous operational queues persisted in PostgreSQL (`supplier_reconciliation_cases` and `supplier_background_jobs`) must therefore be invoked either by a scheduled cron endpoint or a long-lived background worker process.

## Queued Job Types

Implemented in `src/services/fulfilment/jobs.ts` and `src/services/fulfilment/reconciliation.ts`:

1. **`RECONCILIATION`**:
   - Calls `processReconciliationQueue()` to query upstream suppliers for orders stuck in `UNKNOWN` status whose `nextQueryAt <= NOW()`.
   - Uses exponential backoff (`2^attempt * 60_000 ms`) up to `maxQueryAttempts` (default `5`).
   - Transitions confirmed successes to `SUCCESS`, triggers atomic `refundFailedOrder()` on confirmed failures, and escalates exhausted cases to `MANUAL_REVIEW` / `ESCALATED_ADMIN`.
2. **`REFUND_RETRY`**:
   - Re-processes orders in `REFUND_PENDING` if an initial refund reversal experienced a transient failure, calling `refundFailedOrder()`.
3. **`HEALTH_CHECK`**:
   - Executes `runSupplierHealthCheck(supplierId)` to verify upstream connectivity and log latency/balance checks in `supplier_health_logs`.
4. **`PRODUCT_SYNC`**:
   - Executes `syncSupplierCatalogue(adminCtx, supplierId)` to refresh `supplier_product_mappings`.

## Production Deployment Scheduling

To run these workers automatically in production:

- **Scheduled Cron Trigger (Recommended for Vercel / Serverless):**
  - Expose an internal cron-protected route protected by a `CRON_SECRET` Bearer header (never callable anonymously) that invokes `processReconciliationQueue()` every 1–2 minutes and `executePendingSupplierJobs(systemCtx)` every 5 minutes.
- **Persistent Node Worker (Recommended for Container / VM Deployments):**
  - Run a lightweight worker loop (`tsx` script) alongside the Next.js server polling `executePendingSupplierJobs()` and `processReconciliationQueue()` on a 60-second interval with `lockedAt` row coordination.
- **Manual Administrator Actions:**
  - Administrators can immediately query a pending reconciliation case (`QUERY_SUPPLIER`), retry a refund (`RETRY_REFUND`), or trigger manual resolution directly from `/admin/orders` via `POST /api/admin/orders/[orderId]/action`.

## Current Sandbox Status

- In Phase 06 Sandbox/Test Mode (`FULFILMENT_MODE=SANDBOX_TEST`), `ABS_VENDOR`, `MELE_DATA`, and `VTUGATE` adapters operate as template simulations without live telecom delivery.
- External SMS, WhatsApp, and transactional email delivery providers are not yet configured; buyer alerts are persisted in PostgreSQL `notifications` (`channel = 'IN_APP'`) and displayed in the dashboard Transactions & Notifications view.
