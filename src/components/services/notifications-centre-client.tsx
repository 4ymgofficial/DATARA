'use client';

import { useState } from 'react';
import { Check, CheckCheck, Loader2 } from 'lucide-react';
import { Card, CardHeader, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { markNotificationsRead, useNotificationHistory } from '@/lib/notifications-client';

export function NotificationsCentreClient({ portalRole = 'customer' }: { portalRole?: string }) {
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [updatingAll, setUpdatingAll] = useState(false);
  const { data, error, isLoading, isValidating, mutate, size, setSize, notifications, unreadCount, hasMore } = useNotificationHistory();

  const handleMarkRead = async (id?: string) => {
    setActionError(null);
    if (id) setUpdatingId(id);
    else setUpdatingAll(true);
    try {
      await markNotificationsRead(id);
      await mutate();
    } catch {
      setActionError('Unable to update notifications. Please try again.');
    } finally {
      setUpdatingId(null);
      setUpdatingAll(false);
    }
  };

  const filtered = notifications.filter((n) => (filter === 'UNREAD' ? !n.isRead : true));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101D3A] dark:text-white">
            Notification Centre
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Recent account updates and platform alerts for your {portalRole} account.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={() => handleMarkRead()} disabled={updatingAll}>
              <CheckCheck className="mr-1.5 h-3.5 w-3.5" />
              <span>Mark all as read</span>
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                filter === 'ALL'
                  ? 'bg-blue-100 dark:bg-blue-950/60 text-[#287BFF]'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('UNREAD')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                filter === 'UNREAD'
                  ? 'bg-blue-100 dark:bg-blue-950/60 text-[#287BFF]'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>
        </CardHeader>
        <CardContent>
          {(actionError || (error && !data)) && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {actionError ?? 'Notifications could not be loaded. Please try again shortly.'}
            </p>
          )}
          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No notifications found in this view.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  className={`p-4 transition-colors rounded-xl my-1 ${
                    !item.isRead
                      ? 'bg-blue-50/50 dark:bg-blue-950/20 border-l-4 border-[#287BFF]'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </h4>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.body}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap">
                        {new Date(item.createdAt).toLocaleString([], {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                      {!item.isRead && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={updatingId === item.id || updatingAll}
                          onClick={() => handleMarkRead(item.id)}
                        >
                          <Check data-icon="inline-start" />
                          Mark as read
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {!isLoading && hasMore ? (
            <div className="flex justify-center pt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isValidating}
                onClick={() => void setSize(size + 1)}
              >
                {isValidating ? <Loader2 data-icon="inline-start" className="animate-spin" /> : null}
                Load older notifications
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
