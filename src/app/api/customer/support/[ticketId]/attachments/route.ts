import { del, put } from '@vercel/blob';
import { and, count, eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { requireCustomerApi } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';
import { getDb } from '@/services/database/client';
import { supportTicketAttachments, supportTickets } from '@/services/database/schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 3;
const allowedTypes = new Map([
  ['application/pdf', { extension: 'pdf', signature: (bytes: Uint8Array) => ascii(bytes, 0, 5) === '%PDF-' }],
  ['image/jpeg', { extension: 'jpg', signature: (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
  ['image/png', { extension: 'png', signature: (bytes: Uint8Array) => bytes[0] === 0x89 && ascii(bytes, 1, 4) === 'PNG' }],
  ['image/webp', { extension: 'webp', signature: (bytes: Uint8Array) => ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP' }],
]);

function ascii(bytes: Uint8Array, start: number, length: number) {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

type RouteContext = { params: Promise<{ ticketId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const uploadedPaths: string[] = [];
  try {
    const ctx = await requireCustomerApi(request.headers);
    const { ticketId } = await context.params;
    const contentLength = Number(request.headers.get('content-length') ?? 0);
    if (contentLength > MAX_FILE_SIZE * MAX_FILES + 256_000) {
      throw new ApplicationError('VALIDATION_ERROR', 'Attachments exceed the 15 MB request limit.', 413);
    }

    const db = getDb();
    const [ticket] = await db.select({ id: supportTickets.id }).from(supportTickets)
      .where(and(eq(supportTickets.id, ticketId), eq(supportTickets.userId, ctx.userId))).limit(1);
    if (!ticket) throw new ApplicationError('NOT_FOUND', 'Support ticket not found.', 404);

    const formData = await request.formData();
    const files = formData.getAll('files').filter((value): value is File => value instanceof File && value.size > 0);
    if (files.length === 0 || files.length > MAX_FILES) {
      throw new ApplicationError('VALIDATION_ERROR', 'Attach between 1 and 3 files per upload.', 400);
    }
    const [{ totalFiles }] = await db.select({ totalFiles: count() }).from(supportTicketAttachments)
      .where(eq(supportTicketAttachments.ticketId, ticketId));
    if (totalFiles + files.length > 5) {
      throw new ApplicationError('VALIDATION_ERROR', 'A support ticket can include up to 5 evidence files.', 400);
    }

    const saved = [];
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) throw new ApplicationError('VALIDATION_ERROR', 'Each file must be 5 MB or smaller.', 413);
      const type = allowedTypes.get(file.type);
      const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (!type || !type.signature(signature)) {
        throw new ApplicationError('VALIDATION_ERROR', 'Only verified PDF, JPEG, PNG, and WebP files are allowed.', 400);
      }

      const blob = await put(`support-evidence/${ticketId}/${crypto.randomUUID()}.${type.extension}`, file, {
        access: 'private',
        addRandomSuffix: false,
        contentType: file.type,
      });
      uploadedPaths.push(blob.pathname);
      const originalName = file.name.split(/[\\/]/).pop()?.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 255) || `evidence.${type.extension}`;
      const [attachment] = await db.insert(supportTicketAttachments).values({
        ticketId,
        uploadedByUserId: ctx.userId,
        blobPath: blob.pathname,
        fileName: originalName,
        contentType: file.type,
        sizeBytes: file.size,
      }).returning({ id: supportTicketAttachments.id, fileName: supportTicketAttachments.fileName,
        contentType: supportTicketAttachments.contentType, sizeBytes: supportTicketAttachments.sizeBytes });
      if (!attachment) throw new Error('Attachment record could not be created');
      const uploadedIndex = uploadedPaths.indexOf(blob.pathname);
      if (uploadedIndex >= 0) uploadedPaths.splice(uploadedIndex, 1);
      saved.push(attachment);
    }

    return NextResponse.json({ ok: true, data: { attachments: saved } }, { status: 201 });
  } catch (error) {
    await Promise.all(uploadedPaths.map((pathname) => del(pathname).catch(() => undefined)));
    const status = error instanceof ApplicationError ? error.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(error), { status });
  }
}
