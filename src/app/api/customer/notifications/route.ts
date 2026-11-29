import { NextRequest, NextResponse } from 'next/server';
import { and, count, desc, eq, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/services/database/client';
import { notifications } from '@/services/database/schema';
import { requireAuthenticatedApiUser } from '@/lib/security/auth-guards';
import { ApplicationError, toSafeErrorResponse } from '@/lib/security/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuthenticatedApiUser(req.headers);
    const beforeAt = req.nextUrl.searchParams.get('beforeAt');
    const beforeId = req.nextUrl.searchParams.get('beforeId');
    let cursor: { createdAt: Date; id: string } | null = null;

    if (beforeAt || beforeId) {
      const parsedCursor = z
        .object({ beforeAt: z.string().datetime({ offset: true }), beforeId: z.string().uuid() })
        .safeParse({ beforeAt, beforeId });
      if (!parsedCursor.success) {
        throw new ApplicationError('VALIDATION_ERROR', 'Invalid notification cursor.', 400);
      }
      cursor = { createdAt: new Date(parsedCursor.data.beforeAt), id: parsedCursor.data.beforeId };
    }

    const db = getDb();
    const userScope = eq(notifications.userId, ctx.userId);
    const pageScope = cursor
      ? and(
          userScope,
          or(
            lt(notifications.createdAt, cursor.createdAt),
            and(eq(notifications.createdAt, cursor.createdAt), lt(notifications.id, cursor.id)),
          ),
        )
      : userScope;
    const [rows, unreadRows] = await Promise.all([
      db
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
        .where(pageScope)
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(31),
      cursor
        ? Promise.resolve([])
        : db
            .select({ count: count() })
            .from(notifications)
            .where(and(userScope, eq(notifications.isRead, false))),
    ]);

    const hasMore = rows.length > 30;
    const page = rows.slice(0, 30);
    const lastItem = page[page.length - 1];
    const nextCursor = hasMore && lastItem
      ? { beforeAt: lastItem.createdAt.toISOString(), beforeId: lastItem.id }
      : null;

    return NextResponse.json({
      ok: true,
      data: {
        unreadCount: Number(unreadRows[0]?.count ?? 0),
        nextCursor,
        notifications: page.map((n) => ({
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
