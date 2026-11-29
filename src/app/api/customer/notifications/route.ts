import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/services/database/client';
import { notifications } from '@/services/database/schema';
import { requireAuthenticatedApiUser } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    const db = getDb();
    const rows = await db
      .select({
        id: notifications.id,
        channel: notifications.channel,
        title: notifications.title,
        body: notifications.body,
        isRead: notifications.isRead,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, ctx.userId))
      .orderBy(desc(notifications.createdAt))
      .limit(30);

    const unreadCount = rows.filter((n) => !n.isRead).length;

    return NextResponse.json({
      ok: true,
      data: {
        unreadCount,
        notifications: rows.map((n) => ({
          ...n,
          readAt: n.readAt?.toISOString() ?? null,
          createdAt: n.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    const body = await req.json().catch(() => null);
    const parsed = z
      .object({ notificationId: z.string().uuid().optional() })
      .safeParse(body ?? {});

    if (!parsed.success) {
      throw new ApplicationError('VALIDATION_ERROR', 'Invalid notification ID.', 400);
    }

    const db = getDb();
    const now = new Date();

    if (parsed.data.notificationId) {
      await db
        .update(notifications)
        .set({ isRead: true, readAt: now })
        .where(
          and(
            eq(notifications.id, parsed.data.notificationId),
            eq(notifications.userId, ctx.userId),
          ),
        );
    } else {
      await db
        .update(notifications)
        .set({ isRead: true, readAt: now })
        .where(and(eq(notifications.userId, ctx.userId), eq(notifications.isRead, false)));
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const status = err instanceof ApplicationError ? err.statusCode : 500;
    return NextResponse.json(toSafeErrorResponse(err), { status });
  }
}
