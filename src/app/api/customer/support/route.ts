import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { requireAuthenticatedApiUser } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { supportTicketCreateSchema } from '@/lib/validation/schemas';
import { getDb } from '@/services/database/client';
import { orders, supportTicketMessages, supportTickets } from '@/services/database/schema';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    const db = getDb();
    const rows = await db.select().from(supportTickets).where(eq(supportTickets.userId, ctx.userId))
      .orderBy(desc(supportTickets.updatedAt)).limit(50);
    return NextResponse.json({ ok: true, data: { tickets: rows } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    const parsed = supportTicketCreateSchema.safeParse(await req.json());
    if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'Check the support request details.', 400);
    const db = getDb();
    if (parsed.data.orderId) {
      const [ownedOrder] = await db.select({ id: orders.id }).from(orders)
        .where(and(eq(orders.id, parsed.data.orderId), eq(orders.buyerUserId, ctx.userId))).limit(1);
      if (!ownedOrder) throw new ApplicationError('NOT_FOUND', 'The referenced order was not found.', 404);
    }
    const ticket = await db.transaction(async (tx) => {
      const [created] = await tx.insert(supportTickets).values({
        userId: ctx.userId,
        orderId: parsed.data.orderId ?? null,
        subject: parsed.data.subject,
        message: parsed.data.message,
        category: parsed.data.category,
      }).returning();
      if (!created) throw new Error('Support ticket could not be created');
      await tx.insert(supportTicketMessages).values({
        ticketId: created.id,
        authorUserId: ctx.userId,
        message: parsed.data.message,
      });
      return created;
    });
    return NextResponse.json({ ok: true, data: { ticket } }, { status: 201 });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
