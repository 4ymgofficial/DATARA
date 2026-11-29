'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, Link2, Loader2, RefreshCw, ShieldAlert, Zap, Server, Activity } from 'lucide-react';
import { formatDateWAT, formatNairaFromKobo, parseNairaInputToKobo } from '@/lib/utils/currency';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input, Select } from '@/components/ui/input';
import { StatMetric } from '@/components/ui/stat-metric';
import { StatusIndicator } from '@/components/ui/status-badge';
import type { NetworkCode } from '@/types/domain';

export interface AdminSupplierItem {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly adapterKey: string;
  readonly isTemplateOnly: boolean;
  readonly isLiveCapable: boolean;
  readonly supportedServices: readonly string[];
  readonly integrationStatus: string;
  readonly connectionStatus: string;
  readonly priorityOrder: number;
  readonly isActive: boolean;
  readonly isSuspended: boolean;
  readonly suspensionReason: string | null;
  readonly timeoutMs: number;
  readonly rateLimitPerMinute: number;
  readonly apiBaseUrl: string | null;
  readonly supportedNetworks: readonly NetworkCode[];
  readonly docsVerified: boolean;
  readonly docsReferenceUrl: string | null;
  readonly lastHealthCheckAt: string | null;
  readonly lastHealthCheckStatus: string | null;
  readonly lastHealthCheckMessage: string | null;
  readonly averageResponseMs: number | null;
  readonly reliabilityScoreBps: number;
  readonly totalAttempts: number;
  readonly successfulAttempts: number;
  readonly failedAttempts: number;
  readonly unknownAttempts: number;
  readonly availableBalanceKobo: number | null;
  readonly balanceSyncedAt: string | null;
  readonly circuitState: string;
  readonly updatedAt: string;
}

export interface AdminMappingBundleOption {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly category: string;
  readonly networkCode: string;
}

export interface AdminSupplierMappingRow {
  readonly id: string;
  readonly supplierId: string;
  readonly supplierCode: string;
  readonly supplierName: string;
  readonly dataBundleId: string;
  readonly bundleSku: string;
  readonly bundleName: string;
  readonly networkCode: string;
  readonly externalProductCode: string;
  readonly supplierProductName: string | null;
  readonly supplierCategory: string | null;
  readonly supplierCostKobo: number | null;
  readonly supplierAvailabilityStatus: 'UNKNOWN' | 'AVAILABLE' | 'UNAVAILABLE' | 'SUSPENDED';
  readonly mappingStatus: 'UNMAPPED' | 'DRAFT' | 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED' | 'DISABLED';
  readonly confidenceScoreBps: number;
  readonly matchWarnings: readonly string[];
  readonly lastSyncedAt: string | null;
  readonly isActive: boolean;
  readonly updatedAt: string;
}

export interface ReconciliationCaseRow {
  readonly id: string;
  readonly supplierCode: string;
  readonly internalReference: string;
  readonly supplierReference: string | null;
  readonly outcome: string;
  readonly reconciliationStatus: string;
  readonly queryAttempts: number;
  readonly maxQueryAttempts: number;
  readonly lastProviderMessage: string | null;
  readonly resolutionNote: string | null;
  readonly createdAt: string;
}

export function AdminSuppliersClient({
  databaseConfigured,
  initialSuppliers,
  initialBundles,
  initialMappings,
  initialReconciliationCases,
}: {
  databaseConfigured: boolean;
  initialSuppliers: readonly AdminSupplierItem[];
  initialBundles: readonly AdminMappingBundleOption[];
  initialMappings: readonly AdminSupplierMappingRow[];
  initialReconciliationCases: readonly ReconciliationCaseRow[];
}) {
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [bundles] = useState(initialBundles);
  const [mappings, setMappings] = useState(initialMappings);
  const [reconciliationCases, setReconciliationCases] = useState(initialReconciliationCases);

  const [activeTab, setActiveTab] = useState<'suppliers' | 'mappings' | 'reconciliation'>('suppliers');
  const [workingSupplierId, setWorkingSupplierId] = useState(initialSuppliers[0]?.id ?? '');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [mappingForm, setMappingForm] = useState({
    supplierId: initialSuppliers[0]?.id ?? '',
    dataBundleId: initialBundles[0]?.id ?? '',
    externalProductCode: '',
    supplierProductName: '',
    supplierCategory: '',
    supplierCostNaira: '',
    supplierAvailabilityStatus: 'UNKNOWN' as const,
    mappingStatus: 'DRAFT' as const,
    isActive: false,
  });

  async function refreshData() {
    const res = await fetch('/api/admin/suppliers', { cache: 'no-store' });
    const json = await res.json();
    if (res.ok && json.ok) {
      setSuppliers(json.data.suppliers);
      setReconciliationCases(json.data.reconciliationCases);
    }
    const mapRes = await fetch('/api/admin/supplier-mappings', { cache: 'no-store' });
    const mapJson = await mapRes.json();
    if (mapRes.ok && mapJson.ok) {
      setMappings(mapJson.data.mappings);
    }
  }

  async function handleHealthCheck(supplierId: string) {
    setActionLoading(`health-${supplierId}`);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch('/api/admin/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'HEALTH_CHECK', supplierId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error?.message ?? 'Health check failed.');
      setSuccessMessage(`Health check completed: ${json.data.message} (${json.data.responseTimeMs}ms)`);
      await refreshData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Health check failed.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleSyncCatalogue(supplierId: string) {
    setActionLoading(`sync-${supplierId}`);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch('/api/admin/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SYNC_CATALOGUE', supplierId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error?.message ?? 'Catalogue synchronization failed.');
      setSuccessMessage(
        `Catalogue synchronized successfully: ${json.data.matchedCount} high-confidence verified mappings, ${json.data.draftCount} draft mappings.`,
      );
      await refreshData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Catalogue synchronization failed.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleSaveMapping(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const supplierCostKobo = mappingForm.supplierCostNaira.trim()
        ? parseNairaInputToKobo(mappingForm.supplierCostNaira)
        : null;

      const res = await fetch('/api/admin/supplier-mappings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: mappingForm.supplierId,
          dataBundleId: mappingForm.dataBundleId,
          externalProductCode: mappingForm.externalProductCode.trim(),
          supplierProductName: mappingForm.supplierProductName.trim() || null,
          supplierCategory: mappingForm.supplierCategory.trim() || null,
          supplierCostKobo,
          supplierAvailabilityStatus: mappingForm.supplierAvailabilityStatus,
          mappingStatus: mappingForm.mappingStatus,
          isActive: mappingForm.isActive,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error?.message ?? 'Failed to save mapping.');

      await refreshData();
      setSuccessMessage('Supplier product mapping saved and verified.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save mapping.');
    } finally {
      setSaving(false);
    }
  }

  async function handleReviewMapping(mappingId: string, reviewAction: 'APPROVE' | 'REJECT' | 'DISABLE') {
    setActionLoading(`review-${mappingId}`);
    try {
      const res = await fetch('/api/admin/supplier-mappings/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mappingId, action: reviewAction }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error?.message ?? 'Review action failed.');
      await refreshData();
      setSuccessMessage(`Mapping status updated to ${reviewAction}D.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Review action failed.');
    } finally {
      setActionLoading(null);
    }
  }

  const selectedSupplier = suppliers.find((s) => s.id === workingSupplierId) ?? suppliers[0];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          label="Active Suppliers"
          value={String(suppliers.filter((s) => s.isActive && !s.isSuspended).length)}
          caption={`Out of ${suppliers.length} configured upstream slots`}
        />
        <StatMetric
          label="Verified Mappings"
          value={String(mappings.filter((m) => m.mappingStatus === 'VERIFIED').length)}
          caption="Ready for smart routing & order dispatch"
        />
        <StatMetric
          label="Unknown Tx Cases"
          value={String(reconciliationCases.filter((c) => c.reconciliationStatus === 'PENDING_QUERY').length)}
          caption="Protected against duplicate fulfilment"
        />
        <StatMetric
          label="Average Response"
          value={selectedSupplier?.averageResponseMs ? `${selectedSupplier.averageResponseMs}ms` : 'Not measured'}
          caption={selectedSupplier?.isTemplateOnly ? 'No live telemetry available' : `${selectedSupplier?.code ?? 'Supplier'} telemetry`}
        />
      </div>

      {!databaseConfigured ? (
        <Card>
          <CardContent className="p-6 text-sm text-slate-600">
            PostgreSQL is not configured. Configure <code className="font-mono">DATABASE_URL</code> to persist supplier configurations.
          </CardContent>
        </Card>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC4545]"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {successMessage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-[#16A36A]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      ) : null}

      <div role="status" aria-live="polite" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-100">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>Supplier slots are template-only. Live credentials, health checks, catalogue sync, balances, and verified mappings stay unavailable until a provider adapter and its documentation are verified.</p>
      </div>

      {/* Segmented Tab Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab('suppliers')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'suppliers'
              ? 'bg-[#101D3A] text-white dark:bg-[#287BFF]'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
          }`}
        >
          Supplier Registry &amp; Health
        </button>
        <button
          onClick={() => setActiveTab('mappings')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'mappings'
              ? 'bg-[#101D3A] text-white dark:bg-[#287BFF]'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
          }`}
        >
          Product Mapping &amp; Approval ({mappings.length})
        </button>
        <button
          onClick={() => setActiveTab('reconciliation')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'reconciliation'
              ? 'bg-[#101D3A] text-white dark:bg-[#287BFF]'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
          }`}
        >
          Reconciliation &amp; Unknown Tx ({reconciliationCases.length})
        </button>
      </div>

      {activeTab === 'suppliers' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-1 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Server className="h-4 w-4 text-[#287BFF]" />
                  <span>Upstream Aggregators</span>
                </CardTitle>
                <CardDescription>Select a supplier slot to inspect health or configure keys.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {suppliers.map((sup) => (
                  <button
                    key={sup.id}
                    onClick={() => {
                      setWorkingSupplierId(sup.id);
                      setApiKeyInput('');
                    }}
                    className={`w-full flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                      workingSupplierId === sup.id
                        ? 'border-[#287BFF] bg-[#E8F0FF]/50 dark:bg-[#172F62]/60'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[#101D3A] dark:text-white">{sup.code}</span>
                        <StatusIndicator
  tone={sup.isSuspended ? 'error' : sup.isTemplateOnly ? 'warning' : sup.isActive ? 'success' : 'neutral'}
  label={sup.isSuspended ? 'SUSPENDED' : sup.isTemplateOnly ? 'TEMPLATE ONLY' : sup.isActive ? 'ACTIVE' : 'INACTIVE'}
                        />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{sup.name}</p>
                    </div>
                    <span className="font-mono text-xs text-slate-500">#{sup.priorityOrder}</span>
                  </button>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-2 space-y-6">
            {selectedSupplier && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <span>{selectedSupplier.name} ({selectedSupplier.code})</span>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleHealthCheck(selectedSupplier.id)}
                        disabled={selectedSupplier.isTemplateOnly || actionLoading === `health-${selectedSupplier.id}`}
                      >
                        {actionLoading === `health-${selectedSupplier.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Activity className={selectedSupplier.isTemplateOnly ? 'h-3.5 w-3.5 text-slate-400' : 'h-3.5 w-3.5 text-emerald-600'} />
                        )}
                        <span>{selectedSupplier.isTemplateOnly ? 'Live health check unavailable' : 'Test Connection'}</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="navy"
                        onClick={() => handleSyncCatalogue(selectedSupplier.id)}
                        disabled={selectedSupplier.isTemplateOnly || actionLoading === `sync-${selectedSupplier.id}`}
                      >
                        {actionLoading === `sync-${selectedSupplier.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>{selectedSupplier.isTemplateOnly ? 'Catalogue sync unavailable' : 'Sync Catalogue'}</span>
                      </Button>
                    </div>
                  </CardTitle>
                  <CardDescription className="mt-2 flex flex-col gap-1">
                    <span><span className="font-medium">Adapter:</span> {selectedSupplier.isTemplateOnly ? 'Template only; no live calls are implemented.' : 'Live-capable.'}</span>
                    <span><span className="font-medium">Supported services:</span> {selectedSupplier.supportedServices.length ? selectedSupplier.supportedServices.join(', ') : 'None verified'}</span>
                    <span><span className="font-medium">API base:</span> <code className="font-mono text-xs">{selectedSupplier.apiBaseUrl ?? 'Not verified'}</code></span>
                    <span><span className="font-medium">Documentation:</span> {selectedSupplier.docsReferenceUrl ? <a href={selectedSupplier.docsReferenceUrl} target="_blank" rel="noreferrer" className="underline">Verified provider docs</a> : 'Not verified'}</span>
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-xl bg-slate-50 dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 text-xs">
  <div>
  <span className="text-slate-500 block">Connection State</span>
  <span className={selectedSupplier.isTemplateOnly ? 'font-semibold text-amber-700 dark:text-amber-300' : 'font-semibold text-emerald-600'}>{selectedSupplier.isTemplateOnly ? 'Not verified' : selectedSupplier.connectionStatus}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Circuit Breaker</span>
                      <span className="font-semibold text-[#101D3A] dark:text-white">{selectedSupplier.circuitState}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Wallet Balance</span>
                      <span className="font-mono font-semibold text-[#101D3A] dark:text-white">
                        {selectedSupplier.availableBalanceKobo !== null
                          ? formatNairaFromKobo(selectedSupplier.availableBalanceKobo)
                          : 'Not Synced'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Reliability Score</span>
                      <span className="font-mono font-semibold text-[#101D3A] dark:text-white">
                        {(selectedSupplier.reliabilityScoreBps / 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSaving(true);
                      setErrorMessage(null);
                      setSuccessMessage(null);
                      try {
                        const res = await fetch('/api/admin/suppliers', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            action: 'UPDATE_CONFIG',
                            supplierId: selectedSupplier.id,
                            isActive: selectedSupplier.isActive,
                            isSuspended: selectedSupplier.isSuspended,
                            priorityOrder: selectedSupplier.priorityOrder,
                            timeoutMs: selectedSupplier.timeoutMs,
                            rateLimitPerMinute: selectedSupplier.rateLimitPerMinute,
                            apiBaseUrl: selectedSupplier.apiBaseUrl,
                            supportedNetworks: selectedSupplier.supportedNetworks,
                            apiKeyCredential: apiKeyInput.trim() || undefined,
                          }),
                        });
                        const json = await res.json();
                        if (!res.ok || !json.ok) throw new Error(json.error?.message ?? 'Update failed.');
                        setSuccessMessage('Supplier configuration & AES-256-GCM encrypted credentials updated.');
                        setApiKeyInput('');
                        await refreshData();
                      } catch (err) {
                        setErrorMessage(err instanceof Error ? err.message : 'Update failed.');
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800"
                  >
                    <h4 className="text-sm font-semibold text-[#101D3A] dark:text-white flex items-center gap-2">
                      <Zap className="h-4 w-4 text-[#287BFF]" />
                      <span>Secure Credential Management (AES-256-GCM)</span>
                    </h4>
                    <FormField
                      id="api-key-input"
                      label="Upstream API Token / Secret Key"
                      hint={selectedSupplier.isTemplateOnly ? 'This adapter has no live credential flow. Do not enter supplier secrets here.' : 'Encrypted at rest. Existing secret values are never displayed.'}
                    >
                      <Input
                        id="api-key-input"
                        type="password"
                        value={apiKeyInput}
                        disabled={selectedSupplier.isTemplateOnly}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder="Enter new API key to rotate or configure"
                      />
                    </FormField>
                    <div className="flex justify-end">
  <Button type="submit" disabled={saving || selectedSupplier.isTemplateOnly}>
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                        <span>{selectedSupplier.isTemplateOnly ? 'Credentials unavailable for template' : 'Save Secure Credentials'}</span>
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {activeTab === 'mappings' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-[#287BFF]" />
                <span>Map Bundle to Upstream Product</span>
              </CardTitle>
              <CardDescription>
                Link DATARA data bundle SKUs to verified upstream aggregator product codes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveMapping} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <FormField id="m-sup" label="Supplier Slot" required>
                  <Select
                    id="m-sup"
                    value={mappingForm.supplierId}
                    onChange={(e) => setMappingForm((s) => ({ ...s, supplierId: e.target.value }))}
                  >
                    {suppliers.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.code} — {sup.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField id="m-bnd" label="Internal Bundle" required>
                  <Select
                    id="m-bnd"
                    value={mappingForm.dataBundleId}
                    onChange={(e) => setMappingForm((s) => ({ ...s, dataBundleId: e.target.value }))}
                  >
                    {bundles.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.networkCode} — {b.sku} ({b.name})
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField id="m-code" label="External Product Code" required>
                  <Input
                    id="m-code"
                    value={mappingForm.externalProductCode}
                    onChange={(e) => setMappingForm((s) => ({ ...s, externalProductCode: e.target.value }))}
                    placeholder="e.g. ABS-MTN-1GB"
                    required
                  />
                </FormField>
                <FormField id="m-cost" label="Known Supplier Cost (NGN)" hint="Optional wholesale cost">
                  <Input
                    id="m-cost"
                    value={mappingForm.supplierCostNaira}
                    onChange={(e) => setMappingForm((s) => ({ ...s, supplierCostNaira: e.target.value }))}
                    placeholder="250.00"
                  />
                </FormField>
                <FormField id="m-status" label="Mapping Status">
                  <Select
                    id="m-status"
                    value={mappingForm.mappingStatus}
                    onChange={(e) =>
                      setMappingForm((s) => ({
                        ...s,
                        mappingStatus: e.target.value as any,
                      }))
                    }
                  >
                    <option
                      value="VERIFIED"
                      disabled={Boolean(suppliers.find((sup) => sup.id === mappingForm.supplierId)?.isTemplateOnly)}
                    >
                      VERIFIED (requires verified live supplier)
                    </option>
                    <option value="PENDING_REVIEW">PENDING_REVIEW</option>
                    <option value="DRAFT">DRAFT</option>
                    <option value="DISABLED">DISABLED</option>
                  </Select>
                </FormField>
                <div className="flex items-end pb-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    <span>{suppliers.find((sup) => sup.id === mappingForm.supplierId)?.isTemplateOnly ? 'Save Draft Mapping' : 'Save Mapping'}</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Upstream Product Mappings ({mappings.length})</CardTitle>
              <CardDescription>All configured product mappings across suppliers.</CardDescription>
            </CardHeader>
            <CardContent>
              {mappings.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">No supplier product mappings found.</div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-3">Supplier</th>
                        <th className="px-3 py-3">Bundle SKU</th>
                        <th className="px-3 py-3">External Code</th>
                        <th className="px-3 py-3 text-right">Cost</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {mappings.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-3 font-mono font-semibold text-[#101D3A] dark:text-white">{m.supplierCode}</td>
                          <td className="px-3 py-3">
                            <div className="font-mono font-semibold">{m.bundleSku}</div>
                            <div className="text-[11px] text-slate-500">{m.networkCode} · {m.bundleName}</div>
                          </td>
                          <td className="px-3 py-3 font-mono text-slate-700 dark:text-slate-300">{m.externalProductCode}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {m.supplierCostKobo !== null ? formatNairaFromKobo(m.supplierCostKobo) : 'Unknown'}
                          </td>
                          <td className="px-3 py-3">
                            <StatusIndicator
                              tone={m.mappingStatus === 'VERIFIED' ? 'success' : m.mappingStatus === 'DISABLED' ? 'error' : 'warning'}
                              label={m.mappingStatus}
                            />
                          </td>
                          <td className="px-3 py-3 text-right space-x-2">
                            {m.mappingStatus !== 'VERIFIED' && (
                              <button
                                onClick={() => handleReviewMapping(m.id, 'APPROVE')}
                                disabled={Boolean(suppliers.find((sup) => sup.code === m.supplierCode)?.isTemplateOnly)}
                                className="text-emerald-600 font-semibold hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Approve
                              </button>
                            )}
                            {m.mappingStatus !== 'DISABLED' && (
                              <button
                                onClick={() => handleReviewMapping(m.id, 'DISABLE')}
                                className="text-red-600 font-semibold hover:underline"
                              >
                                Disable
                              </button>
                            )}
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
      )}

      {activeTab === 'reconciliation' && (
        <Card>
          <CardHeader>
            <CardTitle>Unknown Transaction Protection &amp; Reconciliation</CardTitle>
            <CardDescription>
              Orders where upstream timeouts occurred are quarantined as UNKNOWN to prevent duplicate fulfilment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reconciliationCases.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No active reconciliation cases. All transactions are fully reconciled.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-3">Supplier</th>
                      <th className="px-3 py-3">Internal Ref</th>
                      <th className="px-3 py-3">Supplier Ref</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-3 py-3">Provider Message</th>
                      <th className="px-3 py-3">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reconciliationCases.map((c) => (
                      <tr key={c.id}>
                        <td className="px-3 py-3 font-mono font-semibold">{c.supplierCode}</td>
                        <td className="px-3 py-3 font-mono">{c.internalReference}</td>
                        <td className="px-3 py-3 font-mono text-slate-500">{c.supplierReference ?? 'None'}</td>
                        <td className="px-3 py-3">
                          <StatusIndicator
                            tone={c.reconciliationStatus === 'RESOLVED_SUCCESS' ? 'success' : c.reconciliationStatus === 'ESCALATED_ADMIN' ? 'error' : 'warning'}
                            label={c.reconciliationStatus}
                          />
                        </td>
                        <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{c.lastProviderMessage ?? 'Pending query'}</td>
                        <td className="px-3 py-3 text-slate-500">{formatDateWAT(c.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
