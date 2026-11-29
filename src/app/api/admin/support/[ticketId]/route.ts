import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { requireAdminApi, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { adminSupportUpdateSchema } from '@/lib/validation/schemas';
import { recordAuditEvent } from '@/lib/security/audit';
import { getDb } from '@/services/database/client';
import { notifications, supportTicketAttachments, supportTicketMessages, supportTickets } from '@/services/database/schema';

type RouteContext = { params: Promise<{ ticketId: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_support');
    const { ticketId } = await context.params;
    const db = getDb();
    const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, ticketId)).limit(1);
    if (!ticket) throw new ApplicationError('NOT_FOUND', 'Support ticket not found.', 404);
    const messages = await db.select().from(supportTicketMessages).where(eq(supportTicketMessages.ticketId, ticketId))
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

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const ctx = await requireAdminApi(req.headers);
    requirePermission(ctx, 'admin:manage_support');
    const { ticketId } = await context.params;
    const parsed = adminSupportUpdateSchema.safeParse(await req.json());
    if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'Invalid support update.', 400);
    const db = getDb();
    const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, ticketId)).limit(1);
    if (!ticket) throw new ApplicationError('NOT_FOUND', 'Support ticket not found.', 404);
    const updated = await db.transaction(async (tx) => {
      if (parsed.data.internalNote) {
        await tx.insert(supportTicketMessages).values({ ticketId, authorUserId: ctx.userId, message: parsed.data.internalNote, isInternal: true });
      }
      if (parsed.data.reply) {
        await tx.insert(supportTicketMessages).values({ ticketId, authorUserId: ctx.userId, message: parsed.data.reply, isInternal: false });
      }
      if (parsed.data.assignToMe && ticket.assignedAdminUserId && ticket.assignedAdminUserId !== ctx.userId) {
        throw new ApplicationError('CONFLICT', 'This ticket is already assigned to another support agent.', 409);
      }
      const [row] = await tx.update(supportTickets).set({
        ...(parsed.data.status ? { status: parsed.data.status, resolvedAt: parsed.data.status === 'RESOLVED' ? new Date() : null } : {}),
        ...(parsed.data.priority ? { priority: parsed.data.priority } : {}),
        assignedAdminUserId: parsed.data.assignToMe ? ctx.userId : ticket.assignedAdminUserId ?? ctx.userId,
        updatedAt: new Date(),
      }).where(eq(supportTickets.id, ticketId)).returning();
      if (parsed.data.status || parsed.data.reply) {
        await tx.insert(notifications).values({
          userId: ticket.userId,
          channel: 'IN_APP',
          title: parsed.data.reply ? 'Support replied to your request' : 'Support request status updated',
          body: parsed.data.reply ? `A support agent replied to “${ticket.subject}”.` : `Your request “${ticket.subject}” is now ${parsed.data.status?.replaceAll('_', ' ').toLowerCase()}.`,
        });
      }
      return row;
    });
    await recordAuditEvent({ actorUserId: ctx.userId, actorRole: ctx.role, action: 'SUPPORT_TICKET_UPDATED',
      resourceType: 'support_ticket', resourceId: ticketId, ipAddress: req.headers.get('x-forwarded-for'),
      metadata: { status: updated?.status ?? ticket.status, priority: updated?.priority ?? ticket.priority,
        assignedToCurrentAgent: updated?.assignedAdminUserId === ctx.userId, internalNoteAdded: Boolean(parsed.data.internalNote) } });
    return NextResponse.json({ ok: true, data: { ticket: updated } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
