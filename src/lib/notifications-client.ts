'use client';

import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';

export interface NotificationItem {
  id: string;
  channel: string;
  title: string;
  body: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsResponse {
  ok: true;
  data: {
    unreadCount: number;
    nextCursor: { beforeAt: string; beforeId: string } | null;
    notifications: NotificationItem[];
  };
}

const NOTIFICATIONS_KEY = '/api/customer/notifications';

async function fetchNotifications(url: string): Promise<NotificationsResponse> {
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Unable to load notifications.');
  return (await response.json()) as NotificationsResponse;
}

export function useNotifications() {
  return useSWR<NotificationsResponse>(NOTIFICATIONS_KEY, fetchNotifications, {
    refreshInterval: 45_000,
    revalidateOnFocus: true,
  });
}

export function useNotificationHistory() {
  const result = useSWRInfinite<NotificationsResponse>(
    (pageIndex, previousPage) => {
      if (pageIndex > 0 && !previousPage?.data.nextCursor) return null;
      if (pageIndex === 0) return NOTIFICATIONS_KEY;
      const cursor = previousPage?.data.nextCursor;
      const params = new URLSearchParams({ beforeAt: cursor!.beforeAt, beforeId: cursor!.beforeId });
      return `${NOTIFICATIONS_KEY}?${params.toString()}`;
    },
    fetchNotifications,
    { revalidateOnFocus: true },
  );

  return {
    ...result,
    notifications: result.data?.flatMap((page) => page.data.notifications) ?? [],
    unreadCount: result.data?.[0]?.data.unreadCount ?? 0,
    hasMore: Boolean(result.data?.[result.data.length - 1]?.data.nextCursor),
  };
}

export async function markNotificationsRead(notificationId?: string): Promise<void> {
  const response = await fetch(NOTIFICATIONS_KEY, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(notificationId ? { notificationId } : {}),
  });

  if (!response.ok) throw new Error('Unable to update notifications. Please try again.');
}
