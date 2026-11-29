import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { businessAccounts, auditEvents } from '@/services/database/schema';

export const dynamic = 'force-dynamic';
const kobo = z.number().int().min(0).max(10_000_000_000);
const schema = z.object({ dailyLimitKobo: kobo, transactionLimitKobo: kobo, approvalLimitKobo: kobo });
export async function PATCH(request: NextRequest, context: { params: Promise<{ businessId: string }> }) {
  try {
    const ctx = await requireAdminApi(request.headers); requirePermission(ctx, 'admin:manage_users');
    const { businessId } = await context.params;
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'All spending limits must be valid non-negative integer kobo amounts.', 400);
    const db = getDb();
    const [updated] = await db.transaction(async (tx) => {
      const rows = await tx.update(businessAccounts).set({ ...parsed.data, updatedAt: new Date() }).where(eq(businessAccounts.id, businessId)).returning();
      if (rows[0]) await tx.insert(auditEvents).values({ actorUserId: ctx.userId, actorRole: ctx.role, action: 'BUSINESS_LIMITS_UPDATED', resourceType: 'BusinessAccount', resourceId: businessId, metadata: parsed.data });
      return rows;
    });
    if (!updated) throw new ApplicationError('NOT_FOUND', 'Business account not found.', 404);
    return NextResponse.json({ ok: true, data: { business: updated } });
  } catch (error) { const status = error instanceof ApplicationError ? error.statusCode : 500; return NextResponse.json(toSafeErrorResponse(error), { status }); }
}
