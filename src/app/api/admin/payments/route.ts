import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import {
  payments,
  reconciliationRecords,
  users,
  webhookEvents,
} from '@/services/database/schema';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { adminPaymentQuerySchema } from '@/lib/validation/schemas';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_payments');

    const parsed = adminPaymentQuerySchema.safeParse({
      page: req.nextUrl.searchParams.get('page') ?? undefined,
      pageSize: req.nextUrl.searchParams.get('pageSize') ?? undefined,
      status: req.nextUrl.searchParams.get('status') ?? undefined,
      q: req.nextUrl.searchParams.get('q') ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid payment filter query.',
          },
        },
        { status: 400 },
      );
    }

    const { page, pageSize, status, q } = parsed.data;
    const offset = (page - 1) * pageSize;
    const db = getDb();

    const filters: SQL[] = [];
    if (status !== 'ALL') {
      filters.push(eq(payments.status, status));
    }
    if (q.length > 0) {
      const pattern = `%${q}%`;
      const searchCond = or(
        ilike(payments.reference, pattern),
        ilike(users.email, pattern),
        ilike(users.name, pattern),
      );
      if (searchCond) filters.push(searchCond);
    }

    const whereClause = filters.length > 0 ? and(...filters) : undefined;

    const [aggregateRow] = await db
      .select({
        totalSuccessfulKobo: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'SUCCESSFUL' THEN ${payments.amountKobo} ELSE 0 END), 0)`,
        totalVolumeKobo: sql<string>`COALESCE(SUM(${payments.amountKobo}), 0)`,
        successfulCount: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'SUCCESSFUL' THEN 1 ELSE 0 END), 0)`,
        pendingCount: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('INITIALIZED', 'PENDING') THEN 1 ELSE 0 END), 0)`,
        failedCount: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('FAILED', 'ABANDONED') THEN 1 ELSE 0 END), 0)`,
        reversedCount: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'REVERSED' THEN 1 ELSE 0 END), 0)`,
      })
      .from(payments);

    const [countRow] = await db
      .select({ total: sql<string>`COUNT(*)` })
      .from(payments)
      .innerJoin(users, eq(users.id, payments.userId))
      .where(whereClause);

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
      .where(whereClause)
      .orderBy(desc(payments.createdAt))
      .limit(pageSize)
      .offset(offset);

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

    const totalItems = Number(countRow?.total ?? 0);

    return NextResponse.json({
      ok: true,
      data: {
        summary: {
          totalSuccessfulKobo: Number(aggregateRow?.totalSuccessfulKobo ?? 0),
          totalVolumeKobo: Number(aggregateRow?.totalVolumeKobo ?? 0),
          successfulCount: Number(aggregateRow?.successfulCount ?? 0),
          pendingCount: Number(aggregateRow?.pendingCount ?? 0),
          failedCount: Number(aggregateRow?.failedCount ?? 0),
          reversedCount: Number(aggregateRow?.reversedCount ?? 0),
        },
        pagination: {
          page,
          pageSize,
          totalItems,
          totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
        },
        payments: rows,
        recentWebhooks,
        latestReconciliation: latestReconciliation ?? null,
      },
    });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
