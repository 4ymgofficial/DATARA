import { desc, eq, sql } from 'drizzle-orm';
import { requireAdmin } from '@/lib/security/auth-guards';
import { getDbOrNull, isDatabaseConfigured } from '@/services/database/client';
import {
  payments,
  reconciliationRecords,
  users,
  webhookEvents,
} from '@/services/database/schema';
import { getPaystackRuntimeConfig } from '@/services/payments/paystack-validator';
import {
  AdminPaymentsClient,
  type AdminPaymentsInitialData,
} from '@/components/admin/admin-payments-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Payments — Admin',
};

export default async function AdminPaymentsPage() {
  await requireAdmin();
  const databaseConfigured = isDatabaseConfigured();
  const paystack = getPaystackRuntimeConfig();
  const db = getDbOrNull();

  let initialData: AdminPaymentsInitialData = {
    databaseConfigured,
    paystackConfigured: paystack.isConfigured,
    summary: {
      totalSuccessfulKobo: 0,
      totalVolumeKobo: 0,
      successfulCount: 0,
      pendingCount: 0,
      failedCount: 0,
      reversedCount: 0,
    },
    pagination: {
      page: 1,
      pageSize: 20,
      totalItems: 0,
      totalPages: 1,
    },
    payments: [],
    recentWebhooks: [],
    latestReconciliation: null,
  };

  if (db) {
    const [aggregateRow] = await db
      .select({
        totalSuccessfulKobo: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'SUCCESSFUL' THEN ${payments.amountKobo} ELSE 0 END), 0)`,
        totalVolumeKobo: sql<string>`COALESCE(SUM(${payments.amountKobo}), 0)`,
        successfulCount: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'SUCCESSFUL' THEN 1 ELSE 0 END), 0)`,
        pendingCount: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('INITIALIZED', 'PENDING') THEN 1 ELSE 0 END), 0)`,
        failedCount: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('FAILED', 'ABANDONED') THEN 1 ELSE 0 END), 0)`,
        reversedCount: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'REVERSED' THEN 1 ELSE 0 END), 0)`,
        totalCount: sql<string>`COUNT(*)`,
      })
      .from(payments);

    const rows = await db
      .select({
        id: payments.id,
        reference: payments.reference,
        gatewayProvider: payments.gatewayProvider,
        channel: payments.channel,
        purpose: payments.purpose,
        paymentMode: payments.paymentMode,
        currency: payments.currency,
        amountKobo: payments.amountKobo,
        feeKobo: payments.feeKobo,
        status: payments.status,
        gatewayStatus: payments.gatewayStatus,
        gatewayResponseMessage: payments.gatewayResponseMessage,
        verifiedAt: payments.verifiedAt,
        creditedAt: payments.creditedAt,
        reversedAt: payments.reversedAt,
        createdAt: payments.createdAt,
        customerId: users.id,
        customerName: users.name,
        customerEmail: users.email,
      })
      .from(payments)
      .innerJoin(users, eq(users.id, payments.userId))
      .orderBy(desc(payments.createdAt))
      .limit(20);

    const recentWebhooks = await db
      .select({
        id: webhookEvents.id,
        provider: webhookEvents.provider,
        eventType: webhookEvents.eventType,
        paymentReference: webhookEvents.paymentReference,
        signatureVerified: webhookEvents.signatureVerified,
        processingStatus: webhookEvents.processingStatus,
        failureReason: webhookEvents.failureReason,
        receivedAt: webhookEvents.receivedAt,
        processedAt: webhookEvents.processedAt,
      })
      .from(webhookEvents)
      .orderBy(desc(webhookEvents.receivedAt))
      .limit(15);

    const [latestReconciliation] = await db
      .select()
      .from(reconciliationRecords)
      .orderBy(desc(reconciliationRecords.createdAt))
      .limit(1);

    const totalItems = Number(aggregateRow?.totalCount ?? 0);

    initialData = {
      databaseConfigured: true,
      paystackConfigured: paystack.isConfigured,
      summary: {
        totalSuccessfulKobo: Number(aggregateRow?.totalSuccessfulKobo ?? 0),
        totalVolumeKobo: Number(aggregateRow?.totalVolumeKobo ?? 0),
        successfulCount: Number(aggregateRow?.successfulCount ?? 0),
        pendingCount: Number(aggregateRow?.pendingCount ?? 0),
        failedCount: Number(aggregateRow?.failedCount ?? 0),
        reversedCount: Number(aggregateRow?.reversedCount ?? 0),
      },
      pagination: {
        page: 1,
        pageSize: 20,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / 20)),
      },
      payments: rows.map((r) => ({
        ...r,
        verifiedAt: r.verifiedAt ? r.verifiedAt.toISOString() : null,
        creditedAt: r.creditedAt ? r.creditedAt.toISOString() : null,
        reversedAt: r.reversedAt ? r.reversedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
      recentWebhooks: recentWebhooks.map((w) => ({
        ...w,
        receivedAt: w.receivedAt.toISOString(),
        processedAt: w.processedAt ? w.processedAt.toISOString() : null,
      })),
      latestReconciliation: latestReconciliation
        ? {
            ...latestReconciliation,
            createdAt: latestReconciliation.createdAt.toISOString(),
          }
        : null,
    };
  }

  return <AdminPaymentsClient initialData={initialData} />;
}
