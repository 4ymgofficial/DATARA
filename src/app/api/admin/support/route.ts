import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { supportTickets, users } from '@/services/database/schema';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_support');
    const rows = await getDb().select({ id: supportTickets.id, subject: supportTickets.subject, category: supportTickets.category,
      priority: supportTickets.priority, status: supportTickets.status, message: supportTickets.message, orderId: supportTickets.orderId,
      assignedAdminUserId: supportTickets.assignedAdminUserId, createdAt: supportTickets.createdAt, updatedAt: supportTickets.updatedAt,
      customerName: users.name, customerEmail: users.email })
      .from(supportTickets).innerJoin(users, eq(users.id, supportTickets.userId))
      .orderBy(desc(supportTickets.updatedAt)).limit(100);
    return NextResponse.json({ ok: true, data: { tickets: rows } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
