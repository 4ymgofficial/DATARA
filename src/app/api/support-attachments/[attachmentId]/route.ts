import { get } from '@vercel/blob';
import { eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedApiUser, requirePermission } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { supportTicketAttachments, supportTickets } from '@/services/database/schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ attachmentId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const ctx = await requireAuthenticatedApiUser(request.headers);
    const { attachmentId } = await context.params;
    const [row] = await getDb().select({ id: supportTicketAttachments.id, blobPath: supportTicketAttachments.blobPath,
      fileName: supportTicketAttachments.fileName, contentType: supportTicketAttachments.contentType,
      userId: supportTickets.userId })
      .from(supportTicketAttachments).innerJoin(supportTickets, eq(supportTicketAttachments.ticketId, supportTickets.id))
      .where(eq(supportTicketAttachments.id, attachmentId)).limit(1);
    if (!row) throw new ApplicationError('NOT_FOUND', 'Attachment not found.', 404);

    if (ctx.userId !== row.userId) {
      if (ctx.role !== 'ADMIN') throw new ApplicationError('FORBIDDEN', 'You cannot access this attachment.', 403);
      requirePermission(ctx, 'admin:manage_support');
    }

    const result = await get(row.blobPath, { access: 'private' });
    if (!result) throw new ApplicationError('NOT_FOUND', 'Attachment not found.', 404);
    if (result.statusCode === 304) return new NextResponse(null, { status: 304 });

    return new NextResponse(result.stream, { headers: {
      'Content-Type': row.contentType,
      'Content-Disposition': `attachment; filename="${row.fileName}"; filename*=UTF-8''${encodeURIComponent(row.fileName)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    } });
  } catch (error) {
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
