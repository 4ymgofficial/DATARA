/**
 * Background Job Architecture for Supplier Infrastructure (Phase 05)
 *
 * Manages asynchronous supplier synchronization, health checks, reconciliation,
 * and balance monitoring with idempotent job queuing, bounded retries, and exponential backoff.
 */

import { eq, and, lte } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import { supplierBackgroundJobs, suppliers } from '@/services/database/schema';
import { runSupplierHealthCheck } from './registry';
import { syncSupplierCatalogue } from './mapping';
import { processReconciliationQueue } from './reconciliation';
import { refundFailedOrder } from '@/services/orders/refund-service';
import { orders } from '@/services/database/schema';
import type { AuthenticatedContext } from '@/lib/security/auth-guards';
import { OrderStatus, type SupplierJobType } from '@/types/domain';

export async function queueSupplierJob(input: {
  jobType: SupplierJobType;
  supplierId?: string | null;
  idempotencyKey: string;
  triggeredByUserId?: string | null;
  delayMs?: number;
}): Promise<string> {
  const db = getDb();
  const nextRunAt = new Date(Date.now() + (input.delayMs ?? 0));

  const [saved] = await db
    .insert(supplierBackgroundJobs)
    .values({
      jobType: input.jobType,
      supplierId: input.supplierId ?? null,
      idempotencyKey: input.idempotencyKey,
      status: 'QUEUED',
      nextRunAt,
      triggeredByUserId: input.triggeredByUserId ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: supplierBackgroundJobs.id });

  return saved?.id ?? 'existing-job';
}

export async function executePendingSupplierJobs(
  systemAdminCtx: AuthenticatedContext,
): Promise<{ processedCount: number; errorsCount: number }> {
  const db = getDb();
  const now = new Date();

  const pending = await db
    .select()
    .from(supplierBackgroundJobs)
    .where(and(eq(supplierBackgroundJobs.status, 'QUEUED'), lte(supplierBackgroundJobs.nextRunAt, now)))
    .limit(10);

  let processedCount = 0;
  let errorsCount = 0;

  for (const job of pending) {
    try {
      await db
        .update(supplierBackgroundJobs)
        .set({ status: 'RUNNING', lockedAt: new Date(), updatedAt: new Date() })
        .where(eq(supplierBackgroundJobs.id, job.id));

      if (job.jobType === 'HEALTH_CHECK' && job.supplierId) {
        await runSupplierHealthCheck(job.supplierId);
      } else if (job.jobType === 'PRODUCT_SYNC' && job.supplierId) {
        await syncSupplierCatalogue(systemAdminCtx, job.supplierId);
      } else if (job.jobType === 'RECONCILIATION') {
        await processReconciliationQueue();
      } else if (job.jobType === 'REFUND_RETRY') {
        const pendingRefunds = await db
          .select({ id: orders.id, failureReason: orders.failureReason })
          .from(orders)
          .where(eq(orders.status, OrderStatus.REFUND_PENDING))
          .limit(20);
        for (const row of pendingRefunds) {
          await refundFailedOrder({
            orderId: row.id,
            reason: row.failureReason ?? 'Background refund retry',
            actorUserId: systemAdminCtx.userId,
            actorRole: 'SYSTEM',
          });
        }
      }

      await db
        .update(supplierBackgroundJobs)
        .set({ status: 'SUCCEEDED', completedAt: new Date(), updatedAt: new Date() })
        .where(eq(supplierBackgroundJobs.id, job.id));

      processedCount += 1;
    } catch (err) {
      errorsCount += 1;
      const nextAttempt = job.attemptCount + 1;
      const failed = nextAttempt >= job.maxAttempts;
      const backoffMs = Math.pow(2, nextAttempt) * 30_000;

      await db
        .update(supplierBackgroundJobs)
        .set({
          status: failed ? 'FAILED' : 'QUEUED',
          attemptCount: nextAttempt,
          nextRunAt: new Date(Date.now() + backoffMs),
          lastError: err instanceof Error ? err.message : 'Unknown background job error',
          updatedAt: new Date(),
        })
        .where(eq(supplierBackgroundJobs.id, job.id));
    }
  }

  return { processedCount, errorsCount };
}
