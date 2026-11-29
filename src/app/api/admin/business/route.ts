import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { businessAccounts, users } from '@/services/database/schema';

export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAdminApi(request.headers); requirePermission(ctx, 'admin:manage_users');
    const accounts = await getDb().select({ id: businessAccounts.id, businessName: businessAccounts.businessName, contactEmail: businessAccounts.contactEmail, contactPhone: businessAccounts.contactPhone, status: businessAccounts.status, ownerUserId: businessAccounts.ownerUserId, ownerName: users.name, dailyLimitKobo: businessAccounts.dailyLimitKobo, transactionLimitKobo: businessAccounts.transactionLimitKobo, approvalLimitKobo: businessAccounts.approvalLimitKobo, createdAt: businessAccounts.createdAt }).from(businessAccounts).innerJoin(users, eq(users.id, businessAccounts.ownerUserId)).orderBy(desc(businessAccounts.createdAt)).limit(200);
    return NextResponse.json({ ok: true, data: { accounts } });
  } catch (error) { const status = error instanceof ApplicationError ? error.statusCode : 500; return NextResponse.json(toSafeErrorResponse(error), { status }); }
}
