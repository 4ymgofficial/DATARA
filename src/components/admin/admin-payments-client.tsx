'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { Loader2, RefreshCw, Search } from 'lucide-react';
import { formatDateWAT, formatNairaFromKobo } from '@/lib/utils/currency';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { StatMetric } from '@/components/ui/stat-metric';
import { StatusIndicator, type StatusTone } from '@/components/ui/status-badge';

export interface AdminPaymentRow {
  readonly id: string;
  readonly reference: string;
  readonly gatewayProvider: string;
  readonly channel: string;
  readonly purpose: string;
  readonly paymentMode: string;
  readonly currency: string;
  readonly amountKobo: number;
  readonly feeKobo: number;
  readonly status: string;
  readonly gatewayStatus: string | null;
  readonly gatewayResponseMessage: string | null;
  readonly verifiedAt: string | null;
  readonly creditedAt: string | null;
  readonly reversedAt: string | null;
  readonly createdAt: string;
  readonly customerId: string;
  readonly customerName: string;
  readonly customerEmail: string;
}

export interface AdminWebhookRow {
  readonly id: string;
  readonly provider: string;
  readonly eventType: string;
  readonly paymentReference: string | null;
  readonly signatureVerified: boolean;
  readonly processingStatus: string;
  readonly failureReason: string | null;
  readonly receivedAt: string;
  readonly processedAt: string | null;
}

export interface AdminReconciliationSummary {
  readonly runReference: string;
  readonly status: string;
  readonly cachedBalanceKobo: number;
  readonly ledgerBalanceKobo: number;
  readonly discrepancyKobo: number;
  readonly checkedPaymentsCount: number;
  readonly uncreditedSuccessfulPaymentsCount: number;
  readonly notes: string | null;
  readonly createdAt: string;
}

export interface AdminPaymentsInitialData {
  readonly databaseConfigured: boolean;
  readonly paystackConfigured: boolean;
  readonly summary: {
    readonly totalSuccessfulKobo: number;
    readonly totalVolumeKobo: number;
    readonly successfulCount: number;
    readonly pendingCount: number;
    readonly failedCount: number;
    readonly reversedCount: number;
  };
  readonly pagination: {
    readonly page: number;
    readonly pageSize: number;
    readonly totalItems: number;
    readonly totalPages: number;
  };
  readonly payments: readonly AdminPaymentRow[];
  readonly recentWebhooks: readonly AdminWebhookRow[];
  readonly latestReconciliation: AdminReconciliationSummary | null;
}

function statusTone(status: string): StatusTone {
  switch (status) {
    case 'SUCCESSFUL':
    case 'PROCESSED':
    case 'MATCHED':
      return 'success';
    case 'FAILED':
    case 'REVERSED':
    case 'DISCREPANCY':
      return 'error';
    case 'PENDING':
    case 'INITIALIZED':
    case 'ABANDONED':
    case 'RECEIVED':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function AdminPaymentsClient({ initialData }: { initialData: AdminPaymentsInitialData }) {
  const [data, setData] = useState<AdminPaymentsInitialData>(initialData);
  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<AdminPaymentRow | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null);

  const fetchPayments = useCallback(
    async (page: number, status: string, q: string) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: String(data.pagination.pageSize),
          status,
          q,
        });
        const res = await fetch(`/api/admin/payments?${params.toString()}`, { cache: 'no-store' });
        const payload = await res.json();
        if (!res.ok || !payload?.ok) {
          setErrorMessage(payload?.error?.message ?? 'Unable to load payment records.');
          return;
        }

        setData((prev) => ({
          ...prev,
          summary: payload.data.summary,
          pagination: payload.data.pagination,
          payments: payload.data.payments,
          recentWebhooks: payload.data.recentWebhooks,
          latestReconciliation: payload.data.latestReconciliation,
        }));
      } catch {
        setErrorMessage('Network error loading payment monitoring data.');
      } finally {
        setIsLoading(false);
      }
    },
    [data.pagination.pageSize],
  );

  const handleFilterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    fetchPayments(1, statusFilter, searchInput);
  };

  const handleRunReconciliation = async () => {
    setIsReconciling(true);
    setErrorMessage(null);
    setReconcileNotice(null);
    try {
      const res = await fetch('/api/admin/reconcile', { method: 'POST' });
      const payload = await res.json();
      if (!res.ok || !payload?.ok) {
        setErrorMessage(payload?.error?.message ?? 'Unable to run wallet reconciliation.');
        return;
      }

      const rec = payload.data.record as AdminReconciliationSummary;
      setReconcileNotice(
        `Reconciliation ${rec.runReference} finished with status ${rec.status} (${rec.notes ?? ''}).`,
      );
      await fetchPayments(data.pagination.page, statusFilter, searchInput);
    } catch {
      setErrorMessage('Network error running reconciliation.');
    } finally {
      setIsReconciling(false);
    }
  };

  if (!data.databaseConfigured) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Financial Monitor Requires PostgreSQL Configuration</CardTitle>
          <CardDescription>
            PostgreSQL <code className="font-mono">DATABASE_URL</code> is not configured in this
            environment. No fabricated payment or ledger totals are displayed.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          label="Successful Wallet Funding"
          value={formatNairaFromKobo(data.summary.totalSuccessfulKobo)}
          caption={`${data.summary.successfulCount} verified test transactions`}
        />
        <StatMetric
          label="Total Payment Volume"
          value={formatNairaFromKobo(data.summary.totalVolumeKobo)}
          caption="Across all payment states"
        />
        <StatMetric
          label="Pending / Failed / Reversed"
          value={`${data.summary.pendingCount} / ${data.summary.failedCount} / ${data.summary.reversedCount}`}
          caption="Count by lifecycle status"
        />
        <StatMetric
          label="Latest Reconciliation"
          value={data.latestReconciliation?.status ?? 'Not Run'}
          caption={
            data.latestReconciliation
              ? `Discrepancy: ${formatNairaFromKobo(data.latestReconciliation.discrepancyKobo)}`
              : 'Run audit check below'
          }
        />
      </div>

      {errorMessage ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#DC4545]">
          {errorMessage}
        </p>
      ) : null}

      {reconcileNotice ? (
        <p role="status" className="rounded-lg border border-[#287BFF]/25 bg-[#E8F0FF] p-3 text-xs text-[#172F62]">
          {reconcileNotice}
        </p>
      ) : null}

      {/* Payments Search, Filter & Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Payment Gateway &amp; Ledger Monitor (Test Mode)</CardTitle>
            <CardDescription>
              Read-only financial inspection. Direct balance or payment history mutation is disabled.
            </CardDescription>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={isReconciling}
            onClick={handleRunReconciliation}
          >
            {isReconciling ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Reconciling...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Run Reconciliation</span>
              </>
            )}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleFilterSubmit} className="grid gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search reference, customer name, or email..."
                aria-label="Search payments"
              />
            </div>
            <div className="sm:col-span-4">
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by payment status"
              >
                <option value="ALL">All Statuses</option>
                <option value="INITIALIZED">INITIALIZED</option>
                <option value="PENDING">PENDING</option>
                <option value="SUCCESSFUL">SUCCESSFUL</option>
                <option value="FAILED">FAILED</option>
                <option value="ABANDONED">ABANDONED</option>
                <option value="REVERSED">REVERSED</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" variant="outline" fullWidth disabled={isLoading}>
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Filter</span>
              </Button>
            </div>
          </form>

          {data.payments.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No payment records match the current search or filter criteria.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Recorded (WAT)</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-medium text-[#101D3A]">{p.reference}</p>
                        <p className="text-[11px] text-slate-500">
                          {p.gatewayProvider} · {p.channel} ({p.paymentMode})
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-[#101D3A]">{p.customerName}</p>
                        <p className="text-slate-500">{p.customerEmail}</p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusIndicator tone={statusTone(p.status)} label={p.status} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDateWAT(p.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#101D3A] tabular-nums">
                        {formatNairaFromKobo(p.amountKobo)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" variant="ghost" onClick={() => setSelectedPayment(p)}>
                          Details
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.totalItems}{' '}
              total records)
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={isLoading || data.pagination.page <= 1}
                onClick={() => fetchPayments(data.pagination.page - 1, statusFilter, searchInput)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isLoading || data.pagination.page >= data.pagination.totalPages}
                onClick={() => fetchPayments(data.pagination.page + 1, statusFilter, searchInput)}
              >
                Next
              </Button>
            </div>
          </div>

          {selectedPayment ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#101D3A]">
                  Audit View: <code className="font-mono">{selectedPayment.reference}</code>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPayment(null)}
                  className="font-medium text-[#287BFF] hover:underline"
                >
                  Close
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-3 text-slate-600">
                <div>Customer: {selectedPayment.customerEmail}</div>
                <div>Mode: {selectedPayment.paymentMode}</div>
                <div>Currency: {selectedPayment.currency}</div>
                <div>Gross: {formatNairaFromKobo(selectedPayment.amountKobo)}</div>
                <div>Gateway Fee: {formatNairaFromKobo(selectedPayment.feeKobo)}</div>
                <div>Gateway Status: {selectedPayment.gatewayStatus ?? 'N/A'}</div>
                <div>
                  Verified:{' '}
                  {selectedPayment.verifiedAt ? formatDateWAT(selectedPayment.verifiedAt) : '—'}
                </div>
                <div>
                  Credited:{' '}
                  {selectedPayment.creditedAt ? formatDateWAT(selectedPayment.creditedAt) : '—'}
                </div>
                <div>
                  Reversed:{' '}
                  {selectedPayment.reversedAt ? formatDateWAT(selectedPayment.reversedAt) : '—'}
                </div>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Webhook & Reconciliation Audit */}
      <Card>
        <CardHeader>
          <CardTitle>Paystack Webhook Processing Log</CardTitle>
          <CardDescription>
            Verified HMAC-SHA512 webhook deliveries and idempotency statuses.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.recentWebhooks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No Paystack webhook deliveries logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Event Type</th>
                    <th className="px-4 py-3">Payment Ref</th>
                    <th className="px-4 py-3">Signature</th>
                    <th className="px-4 py-3">Processing Status</th>
                    <th className="px-4 py-3">Received (WAT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {data.recentWebhooks.map((w) => (
                    <tr key={w.id}>
                      <td className="px-4 py-3 font-mono text-xs text-[#101D3A]">{w.eventType}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {w.paymentReference ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusIndicator
                          tone={w.signatureVerified ? 'success' : 'error'}
                          label={w.signatureVerified ? 'HMAC Verified' : 'Rejected'}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <StatusIndicator tone={statusTone(w.processingStatus)} label={w.processingStatus} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDateWAT(w.receivedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
