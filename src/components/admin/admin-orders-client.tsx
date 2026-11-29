'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { formatDateWAT, formatNairaFromKobo } from '@/lib/utils/currency';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { StatusIndicator, type StatusTone } from '@/components/ui/status-badge';
import { NetworkLogo } from '@/components/ui/network-logo';

export interface AdminOrderRow {
  readonly id: string;
  readonly reference: string;
  readonly recipientPhone: string;
  readonly networkCode: string;
  readonly unitPriceKobo: number;
  readonly costPriceKobo: number | null;
  readonly status: string;
  readonly supplierReference: string | null;
  readonly failureReason: string | null;
  readonly isTest: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt: string | null;
  readonly buyerEmail: string;
  readonly buyerFullName: string;
  readonly buyerRole: string;
  readonly bundleName: string;
  readonly bundleSku: string;
  readonly supplierName: string | null;
  readonly supplierCode: string | null;
}

interface AdminOrderSummary {
  readonly totalOrders: number;
  readonly successfulOrders: number;
  readonly unknownOrReviewOrders: number;
  readonly failedOrRefundedOrders: number;
}

interface OrderInspectorData {
  readonly order: AdminOrderRow & {
    readonly idempotencyKey: string;
    readonly pricingRuleCode: string | null;
    readonly pricingVersion: number | null;
    readonly selectedSupplierId: string | null;
  };
  readonly events: ReadonlyArray<{
    readonly id: string;
    readonly fromStatus: string | null;
    readonly toStatus: string;
    readonly actorRole: string;
    readonly reason: string;
    readonly createdAt: string;
  }>;
  readonly attempts: ReadonlyArray<{
    readonly id: string;
    readonly attemptNumber: number;
    readonly supplierCode: string;
    readonly supplierName: string;
    readonly externalReference: string | null;
    readonly status: string;
    readonly outcomeCategory: string | null;
    readonly responseTimeMs: number | null;
    readonly failureCode: string | null;
    readonly failureMessage: string | null;
    readonly requestedAt: string;
    readonly respondedAt: string | null;
  }>;
  readonly routingDecisions: ReadonlyArray<{
    readonly id: string;
    readonly strategyUsed: string;
    readonly selectionReason: string;
    readonly routingLatencyMs: number | null;
    readonly isSimulation: boolean;
    readonly rejectedCandidates: ReadonlyArray<{
      readonly supplierCode?: string;
      readonly reason?: string;
    }>;
    readonly createdAt: string;
  }>;
  readonly reconciliationCases: ReadonlyArray<{
    readonly id: string;
    readonly internalReference: string;
    readonly supplierReference: string | null;
    readonly reconciliationStatus: string;
    readonly outcome: string;
    readonly queryAttempts: number;
    readonly maxQueryAttempts: number;
    readonly lastProviderMessage: string | null;
    readonly resolutionNote: string | null;
    readonly createdAt: string;
  }>;
  readonly ledgerTransactions: ReadonlyArray<{
    readonly id: string;
    readonly reference: string;
    readonly category: string;
    readonly description: string;
    readonly isTest: boolean;
    readonly postedAt: string;
  }>;
}

type AdminActionType = 'MARK_SUCCESS' | 'REFUND' | 'RETRY_REFUND' | 'QUERY_SUPPLIER' | 'ESCALATE';

function getOrderTone(status: string): StatusTone {
  switch (status) {
    case 'SUCCESS':
    case 'COMPLETED':
      return 'success';
    case 'FAILED':
      return 'error';
    case 'UNKNOWN':
    case 'MANUAL_REVIEW':
    case 'REFUND_PENDING':
    case 'REFUNDED':
    case 'REVERSED':
      return 'warning';
    case 'PROCESSING':
    case 'PROCESSING_FULFILMENT':
    case 'PENDING':
    case 'PAID':
      return 'info';
    default:
      return 'neutral';
  }
}

export function AdminOrdersClient() {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [summary, setSummary] = useState<AdminOrderSummary>({
    totalOrders: 0,
    successfulOrders: 0,
    unknownOrReviewOrders: 0,
    failedOrRefundedOrders: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [networkFilter, setNetworkFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  const [inspectedOrderId, setInspectedOrderId] = useState<string | null>(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [inspectorData, setInspectorData] = useState<OrderInspectorData | null>(null);
  const [inspectorError, setInspectorError] = useState<string | null>(null);

  const [auditReason, setAuditReason] = useState('');
  const [actionBusy, setActionBusy] = useState<AdminActionType | null>(null);

  const fetchOrders = useCallback(
    async (overrides?: { status?: string; network?: string; q?: string }) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const qs = new URLSearchParams({
          status: overrides?.status ?? statusFilter,
          network: overrides?.network ?? networkFilter,
          q: (overrides?.q ?? searchQuery).trim(),
        });
        const res = await fetch(`/api/admin/orders?${qs.toString()}`, { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error?.message ?? 'Failed to load orders.');
        }
        setSummary(
          json.data.summary ?? {
            totalOrders: 0,
            successfulOrders: 0,
            unknownOrReviewOrders: 0,
            failedOrRefundedOrders: 0,
          },
        );
        setOrders(json.data.orders ?? []);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load orders.');
      } finally {
        setLoading(false);
      }
    },
    [networkFilter, searchQuery, statusFilter],
  );

  useEffect(() => {
    let cancelled = false;
    async function loadInitialOrders() {
      try {
        const qs = new URLSearchParams({ status: 'ALL', network: 'ALL', q: '' });
        const res = await fetch(`/api/admin/orders?${qs.toString()}`, { cache: 'no-store' });
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok || !json.ok) {
          throw new Error(json.error?.message ?? 'Failed to load orders.');
        }
        setSummary(
          json.data.summary ?? {
            totalOrders: 0,
            successfulOrders: 0,
            unknownOrReviewOrders: 0,
            failedOrRefundedOrders: 0,
          },
        );
        setOrders(json.data.orders ?? []);
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(err instanceof Error ? err.message : 'Unable to load orders.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void loadInitialOrders();
    return () => {
      cancelled = true;
    };
  }, []);

  const inspectOrder = useCallback(async (orderId: string) => {
    setInspectedOrderId(orderId);
    setInspectorLoading(true);
    setInspectorError(null);
    setActionSuccessMessage(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Unable to load order inspection details.');
      }
      setInspectorData(json.data);
    } catch (err) {
      setInspectorError(err instanceof Error ? err.message : 'Failed to inspect order.');
    } finally {
      setInspectorLoading(false);
    }
  }, []);

  async function submitOrderAction(orderId: string, action: AdminActionType) {
    const trimmedReason = auditReason.trim();
    if (trimmedReason.length < 10) {
      setInspectorError('Enter a clear administrative audit reason (minimum 10 characters).');
      return;
    }

    setActionBusy(action);
    setInspectorError(null);
    setActionSuccessMessage(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason: trimmedReason }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Administrative order action failed.');
      }

      setAuditReason('');
      setActionSuccessMessage(`Administrative action ${action} recorded and executed.`);
      await Promise.all([fetchOrders(), inspectOrder(orderId)]);
    } catch (err) {
      setInspectorError(err instanceof Error ? err.message : 'Administrative action failed.');
    } finally {
      setActionBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Orders</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#101D3A] dark:text-white tabular-nums">
            {summary.totalOrders.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">All recorded purchases</div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Successful</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#16A36A] dark:text-emerald-400 tabular-nums">
            {summary.successfulOrders.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Confirmed completed</div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Unknown / Review
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {summary.unknownOrReviewOrders.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Processing, unknown, or escalated
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Failed / Refunded
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#DC4545] dark:text-red-400 tabular-nums">
            {summary.failedOrRefundedOrders.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Failed or reversed to wallet
          </div>
        </div>
      </div>

      {/* Main Filter & Orders Directory */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Platform Orders &amp; Fulfilment Monitor</CardTitle>
              <CardDescription>
                Live oversight of retail and reseller orders, routing decisions, reconciliation
                cases, and audited administrative interventions.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void fetchOrders()}
              disabled={loading}
              className="whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Orders</span>
            </Button>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Select
              aria-label="Filter by network"
              value={networkFilter}
              onChange={(e) => {
                const nextNetwork = e.target.value;
                setNetworkFilter(nextNetwork);
                void fetchOrders({ network: nextNetwork });
              }}
              className="w-full sm:w-40"
            >
              <option value="ALL">All Networks</option>
              <option value="MTN">MTN</option>
              <option value="AIRTEL">Airtel</option>
              <option value="GLO">Glo</option>
              <option value="9MOBILE">9mobile</option>
            </Select>

            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                const nextStatus = e.target.value;
                setStatusFilter(nextStatus);
                void fetchOrders({ status: nextStatus });
              }}
              className="w-full sm:w-52"
            >
              <option value="ALL">All Statuses</option>
              <option value="PROCESSING">Processing</option>
              <option value="SUCCESS">Success</option>
              <option value="UNKNOWN">Unknown</option>
              <option value="MANUAL_REVIEW">Manual Review</option>
              <option value="FAILED">Failed</option>
              <option value="REFUND_PENDING">Refund Pending</option>
              <option value="REFUNDED">Refunded</option>
              <option value="COMPLETED">Completed (Legacy)</option>
              <option value="REVERSED">Reversed (Legacy)</option>
            </Select>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchOrders();
              }}
              className="flex flex-1 items-center gap-2"
            >
              <Input
                aria-label="Search orders"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by reference, recipient phone, or buyer email..."
              />
              <Button
                type="submit"
                variant="outline"
                size="sm"
                aria-label="Run order search"
                className="whitespace-nowrap shrink-0"
              >
                <Search className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </CardHeader>

        <CardContent>
          {errorMessage ? (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-[#287BFF]" />
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No orders found matching the selected filters.
            </div>
          ) : (
            <>
              {/* Mobile Cards (< lg) */}
              <div className="space-y-3 lg:hidden">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <NetworkLogo network={o.networkCode} size="sm" variant="icon" />
                        <span className="font-mono text-xs font-semibold text-[#101D3A] dark:text-white">
                          {o.reference}
                        </span>
                      </div>
                      <StatusIndicator
                        tone={getOrderTone(o.status)}
                        label={`${o.status}${o.isTest ? ' · Sandbox' : ''}`}
                      />
                    </div>

                    <div className="text-sm font-medium text-[#101D3A] dark:text-white">
                      {o.bundleName} · <span className="font-mono">{o.recipientPhone}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {o.buyerEmail} ({o.buyerRole})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{o.supplierCode ?? 'Unassigned'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatDateWAT(o.createdAt)}</span>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
                      <div className="font-mono text-sm font-bold text-[#101D3A] dark:text-white tabular-nums">
                        {formatNairaFromKobo(o.unitPriceKobo)}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void inspectOrder(o.id)}
                        className="whitespace-nowrap shrink-0"
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                        <span>Inspect</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= lg) */}
              <div className="hidden lg:block overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400">
                      <th className="px-4 py-3 font-semibold">Reference</th>
                      <th className="px-4 py-3 font-semibold">Network &amp; Bundle</th>
                      <th className="px-4 py-3 font-semibold">Recipient</th>
                      <th className="px-4 py-3 font-semibold">Buyer</th>
                      <th className="px-4 py-3 font-semibold">Supplier</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Amount</th>
                      <th className="px-4 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-[#101D3A]">
                    {orders.map((o) => {
                      const isSelected = inspectedOrderId === o.id;
                      return (
                        <tr
                          key={o.id}
                          className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/40 ${
                            isSelected ? 'bg-[#E8F0FF]/40 dark:bg-[#172F62]/40' : ''
                          }`}
                        >
                          <td className="px-4 py-3 align-middle">
                            <div className="font-mono font-semibold text-[#101D3A] dark:text-white">
                              {o.reference}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatDateWAT(o.createdAt)}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="flex items-center gap-2">
                              <NetworkLogo network={o.networkCode} size="sm" variant="icon" />
                              <div>
                                <div className="font-medium text-[#101D3A] dark:text-white">
                                  {o.bundleName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {o.networkCode} · {o.bundleSku}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle font-mono text-[#101D3A] dark:text-slate-200 tabular-nums">
                            {o.recipientPhone}
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="text-[#101D3A] dark:text-white">{o.buyerEmail}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {o.buyerRole}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle text-slate-600 dark:text-slate-300">
                            <div>{o.supplierCode ?? 'Unassigned'}</div>
                            {o.supplierReference ? (
                              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {o.supplierReference}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <StatusIndicator
                              tone={getOrderTone(o.status)}
                              label={`${o.status}${o.isTest ? ' · Sandbox' : ''}`}
                            />
                          </td>
                          <td className="px-4 py-3 align-middle text-right font-mono font-semibold text-[#101D3A] dark:text-white tabular-nums">
                            <div>{formatNairaFromKobo(o.unitPriceKobo)}</div>
                            {o.costPriceKobo !== null ? (
                              <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                Base {formatNairaFromKobo(o.costPriceKobo)}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 align-middle text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void inspectOrder(o.id)}
                              className="whitespace-nowrap shrink-0"
                            >
                              <Eye className="mr-1.5 h-3.5 w-3.5" />
                              <span>Inspect</span>
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Order Inspector Panel */}
      {inspectedOrderId ? (
        <Card className="border-[#287BFF]/40">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>
                Order Inspector
                {inspectorData ? ` · ${inspectorData.order.reference}` : ''}
              </CardTitle>
              <CardDescription>
                Full audit view covering buyer pricing, wholesale cost, routing decisions,
                supplier attempts, reconciliation cases, ledger postings, and interventions.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Close order inspector"
              onClick={() => {
                setInspectedOrderId(null);
                setInspectorData(null);
                setInspectorError(null);
                setActionSuccessMessage(null);
              }}
              className="whitespace-nowrap shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>

          <CardContent>
            {inspectorLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-7 w-7 animate-spin text-[#287BFF]" />
              </div>
            ) : inspectorData ? (
              <div className="space-y-6">
                {inspectorError ? (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{inspectorError}</span>
                  </div>
                ) : null}

                {actionSuccessMessage ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-[#16A36A] dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{actionSuccessMessage}</span>
                  </div>
                ) : null}

                {/* Buyer, Pricing & Margin Metadata */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-4 text-xs">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Buyer Account</div>
                    <div className="mt-1 font-semibold text-[#101D3A] dark:text-white">
                      {inspectorData.order.buyerFullName}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      {inspectorData.order.buyerEmail} · {inspectorData.order.buyerRole}
                    </div>
                  </div>

                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Bundle &amp; Recipient</div>
                    <div className="mt-1 font-semibold text-[#101D3A] dark:text-white">
                      {inspectorData.order.networkCode} · {inspectorData.order.bundleName}
                    </div>
                    <div className="font-mono text-slate-600 dark:text-slate-300">
                      {inspectorData.order.recipientPhone} · {inspectorData.order.bundleSku}
                    </div>
                  </div>

                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Selling vs Base Cost</div>
                    <div className="mt-1 font-mono font-bold text-[#101D3A] dark:text-white tabular-nums">
                      {formatNairaFromKobo(inspectorData.order.unitPriceKobo)}
                      {inspectorData.order.costPriceKobo !== null
                        ? ` / ${formatNairaFromKobo(inspectorData.order.costPriceKobo)}`
                        : ''}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      Rule: {inspectorData.order.pricingRuleCode ?? 'Standard'} (v
                      {inspectorData.order.pricingVersion ?? 1})
                    </div>
                  </div>

                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Status &amp; Mode</div>
                    <div className="mt-1">
                      <StatusIndicator
                        tone={getOrderTone(inspectorData.order.status)}
                        label={`${inspectorData.order.status}${
                          inspectorData.order.isTest ? ' · Sandbox' : ''
                        }`}
                      />
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      Ref: {inspectorData.order.supplierReference ?? 'Pending'}
                    </div>
                  </div>
                </div>

                {inspectorData.order.failureReason ? (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                    <span className="font-semibold">Failure / Investigation Note: </span>
                    {inspectorData.order.failureReason}
                  </div>
                ) : null}

                {/* Fulfilment Attempts & Routing Decisions */}
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-[#101D3A] dark:text-white">
                      Fulfilment Attempts ({inspectorData.attempts.length})
                    </h4>
                    {inspectorData.attempts.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500">
                        No supplier dispatch attempt recorded for this order.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {inspectorData.attempts.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#101D3A] dark:text-white">
                                Attempt #{a.attemptNumber} · {a.supplierName} ({a.supplierCode})
                              </span>
                              <StatusIndicator tone={getOrderTone(a.status)} label={a.status} />
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              External Ref: {a.externalReference ?? 'None'} · Outcome:{' '}
                              {a.outcomeCategory ?? 'N/A'} ·{' '}
                              {a.responseTimeMs !== null ? `${a.responseTimeMs}ms` : 'N/A'}
                            </div>
                            {a.failureMessage ? (
                              <div className="text-slate-600 dark:text-slate-300">
                                {a.failureMessage}
                              </div>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-[#101D3A] dark:text-white">
                      Smart Routing Decisions ({inspectorData.routingDecisions.length})
                    </h4>
                    {inspectorData.routingDecisions.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500">
                        No routing decision record logged.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {inspectorData.routingDecisions.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#101D3A] dark:text-white">
                                Strategy: {r.strategyUsed}
                                {r.isSimulation ? ' (Sandbox)' : ''}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {r.routingLatencyMs !== null ? `${r.routingLatencyMs}ms` : ''}
                              </span>
                            </div>
                            <div className="text-slate-600 dark:text-slate-300">
                              {r.selectionReason}
                            </div>
                            {r.rejectedCandidates.length > 0 ? (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                Rejected:{' '}
                                {r.rejectedCandidates
                                  .map(
                                    (c) => `${c.supplierCode ?? 'SUPPLIER'}: ${c.reason ?? 'excluded'}`,
                                  )
                                  .join(' · ')}
                              </div>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Reconciliation Cases & Ledger Transactions */}
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-[#101D3A] dark:text-white">
                      Reconciliation Cases ({inspectorData.reconciliationCases.length})
                    </h4>
                    {inspectorData.reconciliationCases.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500">
                        No unknown-transaction reconciliation case opened.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {inspectorData.reconciliationCases.map((rc) => (
                          <div
                            key={rc.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-[#101D3A] dark:text-white">
                                {rc.reconciliationStatus}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                Queries: {rc.queryAttempts}/{rc.maxQueryAttempts}
                              </span>
                            </div>
                            <div className="text-slate-600 dark:text-slate-300">
                              {rc.resolutionNote ?? rc.lastProviderMessage ?? 'Pending status query'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-[#101D3A] dark:text-white">
                      Ledger Postings ({inspectorData.ledgerTransactions.length})
                    </h4>
                    {inspectorData.ledgerTransactions.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500">
                        No ledger transactions linked to this order.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {inspectorData.ledgerTransactions.map((tx) => (
                          <div
                            key={tx.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-[#101D3A] dark:text-white">
                                {tx.reference} · {tx.category}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {formatDateWAT(tx.postedAt)}
                              </span>
                            </div>
                            <div className="text-slate-600 dark:text-slate-300">{tx.description}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Immutable Order Events Timeline */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-[#101D3A] dark:text-white">
                    Immutable Order Lifecycle Timeline ({inspectorData.events.length})
                  </h4>
                  {inspectorData.events.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500">
                      No order events recorded.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {inspectorData.events.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <Clock className="h-3.5 w-3.5 text-[#287BFF]" />
                            <span className="font-mono font-semibold text-[#101D3A] dark:text-white">
                              {ev.fromStatus ?? 'INIT'} → {ev.toStatus}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              ({ev.actorRole})
                            </span>
                            <span className="text-slate-600 dark:text-slate-300">{ev.reason}</span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {formatDateWAT(ev.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Audited Administrative Interventions */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#101D3A] dark:text-white">
                    <ShieldAlert className="h-4 w-4 text-[#287BFF]" />
                    <span>Audited Administrative Action</span>
                  </div>

                  <Input
                    aria-label="Administrative audit reason"
                    value={auditReason}
                    onChange={(e) => setAuditReason(e.target.value)}
                    placeholder="Enter mandatory audit reason or supplier evidence (minimum 10 characters)..."
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    {inspectorData.reconciliationCases.length > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={actionBusy !== null}
                        onClick={() =>
                          void submitOrderAction(inspectorData.order.id, 'QUERY_SUPPLIER')
                        }
                        className="whitespace-nowrap shrink-0"
                      >
                        {actionBusy === 'QUERY_SUPPLIER' ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        <span>Query Supplier</span>
                      </Button>
                    ) : null}

                    {['PROCESSING', 'UNKNOWN', 'MANUAL_REVIEW', 'PROCESSING_FULFILMENT'].includes(
                      inspectorData.order.status,
                    ) ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={actionBusy !== null}
                        onClick={() =>
                          void submitOrderAction(inspectorData.order.id, 'MARK_SUCCESS')
                        }
                        className="whitespace-nowrap shrink-0"
                      >
                        {actionBusy === 'MARK_SUCCESS' ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        <span>Mark Success</span>
                      </Button>
                    ) : null}

                    {!['REFUNDED', 'REVERSED'].includes(inspectorData.order.status) ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={actionBusy !== null}
                        onClick={() =>
                          void submitOrderAction(
                            inspectorData.order.id,
                            inspectorData.order.status === 'REFUND_PENDING'
                              ? 'RETRY_REFUND'
                              : 'REFUND',
                          )
                        }
                        className="whitespace-nowrap shrink-0"
                      >
                        {actionBusy === 'REFUND' || actionBusy === 'RETRY_REFUND' ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        <span>
                          {inspectorData.order.status === 'REFUND_PENDING'
                            ? 'Retry Wallet Refund'
                            : 'Trigger Wallet Refund'}
                        </span>
                      </Button>
                    ) : null}

                    {['PROCESSING', 'UNKNOWN', 'REFUND_PENDING'].includes(
                      inspectorData.order.status,
                    ) ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={actionBusy !== null}
                        onClick={() => void submitOrderAction(inspectorData.order.id, 'ESCALATE')}
                        className="whitespace-nowrap shrink-0"
                      >
                        {actionBusy === 'ESCALATE' ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        <span>Escalate Review</span>
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#DC4545] dark:text-red-400">
                {inspectorError ?? 'Order inspection details unavailable.'}
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
