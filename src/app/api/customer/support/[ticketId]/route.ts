import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { requireAuthenticatedApiUser } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { supportReplySchema } from '@/lib/validation/schemas';
import { getDb } from '@/services/database/client';
import { supportTicketAttachments, supportTicketMessages, supportTickets } from '@/services/database/schema';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ ticketId: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    const { ticketId } = await context.params;
    const db = getDb();
    const [ticket] = await db.select().from(supportTickets)
      .where(and(eq(supportTickets.id, ticketId), eq(supportTickets.userId, ctx.userId))).limit(1);
    if (!ticket) throw new ApplicationError('NOT_FOUND', 'Support ticket not found.', 404);
    const messages = await db.select({ id: supportTicketMessages.id, message: supportTicketMessages.message, createdAt: supportTicketMessages.createdAt })
      .from(supportTicketMessages).where(and(eq(supportTicketMessages.ticketId, ticketId), eq(supportTicketMessages.isInternal, false)))
      .orderBy(asc(supportTicketMessages.createdAt));
    const attachments = await db.select({ id: supportTicketAttachments.id, fileName: supportTicketAttachments.fileName,
      contentType: supportTicketAttachments.contentType, sizeBytes: supportTicketAttachments.sizeBytes, createdAt: supportTicketAttachments.createdAt })
      .from(supportTicketAttachments).where(eq(supportTicketAttachments.ticketId, ticketId))
      .orderBy(asc(supportTicketAttachments.createdAt));
    return NextResponse.json({ ok: true, data: { ticket, messages, attachments } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    const { ticketId } = await context.params;
    const parsed = supportReplySchema.safeParse(await req.json());
    if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'A reply is required.', 400);
    const db = getDb();
    const result = await db.transaction(async (tx) => {
      const [ticket] = await tx.select().from(supportTickets)
        .where(and(eq(supportTickets.id, ticketId), eq(supportTickets.userId, ctx.userId))).limit(1);
      if (!ticket) throw new ApplicationError('NOT_FOUND', 'Support ticket not found.', 404);
      if (ticket.status === 'CLOSED') throw new ApplicationError('CONFLICT', 'This ticket is closed.', 409);
      await tx.insert(supportTicketMessages).values({ ticketId, authorUserId: ctx.userId, message: parsed.data.message });
      const [updated] = await tx.update(supportTickets).set({ status: 'OPEN', updatedAt: new Date() })
        .where(eq(supportTickets.id, ticketId)).returning();
      return updated;
    });
    return NextResponse.json({ ok: true, data: { ticket: result } }, { status: 201 });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
