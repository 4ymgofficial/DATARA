'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, Clock, Eye, Loader2, X } from 'lucide-react';
import { formatDateWAT, formatNairaFromKobo } from '@/lib/utils/currency';
import { Button, buttonClassName } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusIndicator, type StatusTone } from '@/components/ui/status-badge';
import { NetworkLogo } from '@/components/ui/network-logo';

export interface BuyerOrderItem {
  readonly id: string;
  readonly reference: string;
  readonly recipientPhone: string;
  readonly networkCode: string;
  readonly unitPriceKobo: number;
  readonly status: string;
  readonly safeStatusLabel: string;
  readonly safeStatusDescription: string;
  readonly safeStatusTone: StatusTone;
  readonly supplierReference: string | null;
  readonly isTest: boolean;
  readonly bundleName: string;
  readonly createdAt: string;
  readonly completedAt: string | null;
}

export interface BuyerPaymentItem {
  readonly id: string;
  readonly reference: string;
  readonly channel: string;
  readonly gatewayProvider: string;
  readonly paymentMode: string;
  readonly amountKobo: number;
  readonly status: string;
  readonly createdAt: string;
}

export interface BuyerNotificationItem {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly isRead: boolean;
  readonly createdAt: string;
}

interface OrderDetailPayload {
  readonly order: BuyerOrderItem & {
    bundleAllowanceMb: number;
    bundleValidity: string;
    updatedAt: string;
  };
  readonly timeline: ReadonlyArray<{
    readonly id: string;
    readonly statusLabel: string;
    readonly description: string;
    readonly tone: StatusTone;
    readonly createdAt: string;
  }>;
}

function paymentTone(status: string): StatusTone {
  switch (status) {
    case 'SUCCESSFUL':
      return 'success';
    case 'FAILED':
    case 'REVERSED':
      return 'error';
    case 'INITIALIZED':
    case 'PENDING':
    case 'ABANDONED':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function OrdersTrackerClient({
  dbReady,
  buyDataHref,
  initialOrders,
  initialPayments,
  initialNotifications,
  portalLabel,
}: {
  dbReady: boolean;
  buyDataHref: string;
  initialOrders: readonly BuyerOrderItem[];
  initialPayments: readonly BuyerPaymentItem[];
  initialNotifications: readonly BuyerNotificationItem[];
  portalLabel: string;
}) {
  const [orders] = useState(initialOrders);
  const [notificationsList, setNotificationsList] = useState(initialNotifications);
  const [markingRead, setMarkingRead] = useState(false);

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [orderDetail, setOrderDetail] = useState<OrderDetailPayload | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const unreadCount = notificationsList.filter((n) => !n.isRead).length;

  async function inspectOrder(orderId: string) {
    setSelectedOrderId(orderId);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await fetch(`/api/customer/orders/${orderId}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Unable to load order details.');
      }
      setOrderDetail(json.data);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Unable to load order details.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function markAllNotificationsRead() {
    setMarkingRead(true);
    try {
      const res = await fetch('/api/customer/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        setNotificationsList((prev) => prev.map((n) => ({ ...n, isRead: true })));
      }
    } finally {
      setMarkingRead(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Data Purchase Orders Grid */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{portalLabel} Data Purchase Orders</CardTitle>
            <CardDescription>
              Track purchase status, provider references, automatic refunds, and event history.
            </CardDescription>
          </div>
          <Link
            href={buyDataHref}
            className={buttonClassName({ variant: 'primary', size: 'sm' })}
          >
            Buy Data Bundle
          </Link>
        </CardHeader>
        <CardContent>
          {!dbReady ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
              PostgreSQL is not configured in this environment.
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
              No data purchases placed yet. Visit Buy Data to place your first order.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {orders.map((o) => (
                <div
                  key={o.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 shadow-xs"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <NetworkLogo network={o.networkCode} size="sm" variant="badge" />
                        <span className="font-mono text-xs font-semibold text-[#101D3A] dark:text-white">
                          {o.reference}
                        </span>
                      </div>
                      <StatusIndicator
                        tone={o.safeStatusTone}
                        label={`${o.safeStatusLabel}${o.isTest ? ' · Sandbox' : ''}`}
                      />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#101D3A] dark:text-white">
                        {o.bundleName}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Recipient: <span className="font-mono">{o.recipientPhone}</span> ·{' '}
                        {formatDateWAT(o.createdAt)}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {o.safeStatusDescription}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
                    <span className="font-mono text-base font-bold text-[#101D3A] dark:text-white tabular-nums">
                      {formatNairaFromKobo(o.unitPriceKobo)}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void inspectOrder(o.id)}
                    >
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      <span>Details</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Order Detail Panel */}
      {selectedOrderId ? (
        <Card className="border-[#287BFF]/40">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>
                Order Receipt &amp; Timeline
                {orderDetail ? ` · ${orderDetail.order.reference}` : ''}
              </CardTitle>
              <CardDescription>
                Authoritative order status, provider confirmation reference, and lifecycle events.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedOrderId(null);
                setOrderDetail(null);
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            {detailLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-[#287BFF]" />
              </div>
            ) : detailError ? (
              <p className="text-sm text-[#DC4545] dark:text-red-400">{detailError}</p>
            ) : orderDetail ? (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-4 text-xs">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Bundle</div>
                    <div className="mt-0.5 font-semibold text-[#101D3A] dark:text-white">
                      {orderDetail.order.networkCode} · {orderDetail.order.bundleName} (
                      {orderDetail.order.bundleValidity})
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Recipient &amp; Amount</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#101D3A] dark:text-white">
                      {orderDetail.order.recipientPhone} ·{' '}
                      {formatNairaFromKobo(orderDetail.order.unitPriceKobo)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Provider Reference</div>
                    <div className="mt-0.5 font-mono text-[#101D3A] dark:text-white">
                      {orderDetail.order.supplierReference ?? 'Pending / Not assigned'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Status History
                  </h4>
                  {orderDetail.timeline.length === 0 ? (
                    <p className="text-xs text-slate-500">Order recorded at {formatDateWAT(orderDetail.order.createdAt)}.</p>
                  ) : (
                    <div className="space-y-2">
                      {orderDetail.timeline.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <Clock className="h-3.5 w-3.5 text-[#287BFF]" />
                            <StatusIndicator tone={ev.tone} label={ev.statusLabel} />
                            <span className="text-slate-600 dark:text-slate-300">{ev.description}</span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500">
                            {formatDateWAT(ev.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* 2. In-App Notifications */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#287BFF]" />
            <div>
              <CardTitle>Order &amp; Refund Notifications</CardTitle>
              <CardDescription>
                In-app purchase, refund, and reconciliation alerts ({unreadCount} unread). External
                SMS/WhatsApp/email dispatch activates once notification providers are configured.
              </CardDescription>
            </div>
          </div>
          {unreadCount > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={markingRead}
              onClick={() => void markAllNotificationsRead()}
            >
              <CheckCheck className="mr-1.5 h-3.5 w-3.5" />
              <span>Mark All Read</span>
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {notificationsList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-5 text-center text-xs text-slate-500">
              No purchase or refund notifications yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {notificationsList.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    n.isRead
                      ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A]'
                      : 'border-[#287BFF]/40 bg-[#E8F0FF]/40 dark:bg-[#172F62]/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#101D3A] dark:text-white">{n.title}</span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {formatDateWAT(n.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Wallet Funding Deposits */}
      <Card>
        <CardHeader>
          <CardTitle>Wallet Funding History</CardTitle>
          <CardDescription>
            Paystack wallet funding deposits and double-entry ledger settlements.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!dbReady ? null : initialPayments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 text-center text-sm text-slate-600 dark:text-slate-400">
              No wallet funding deposits recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {initialPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#101D3A] dark:text-white">
                        {p.reference}
                      </span>
                      <StatusIndicator tone={paymentTone(p.status)} label={p.status} />
                      <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {p.channel}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {p.gatewayProvider} ({p.paymentMode}) · {formatDateWAT(p.createdAt)}
                    </div>
                  </div>
                  <div className="font-mono text-base font-bold text-[#101D3A] dark:text-white tabular-nums sm:text-right">
                    {formatNairaFromKobo(p.amountKobo)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
