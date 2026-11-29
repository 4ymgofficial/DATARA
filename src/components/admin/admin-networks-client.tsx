'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Pencil, RefreshCw, ShieldAlert } from 'lucide-react';
import { formatDataAllowance, formatDateWAT } from '@/lib/utils/currency';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input, Textarea } from '@/components/ui/input';
import { StatMetric } from '@/components/ui/stat-metric';
import { StatusIndicator } from '@/components/ui/status-badge';
import { NetworkLogo } from '@/components/ui/network-logo';

export interface AdminNetworkRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly slug: string;
  readonly displayName: string;
  readonly logoRef: string | null;
  readonly brandColorHex: string;
  readonly isActive: boolean;
  readonly isInMaintenance: boolean;
  readonly maintenanceMessage: string | null;
  readonly sortOrder: number;
  readonly updatedAt: string;
  readonly stats: {
    readonly totalBundles: number;
    readonly activeBundles: number;
    readonly inactiveBundles: number;
    readonly featuredBundles: number;
  };
  readonly associatedBundles: readonly {
    readonly id: string;
    readonly sku: string;
    readonly name: string;
    readonly category: string;
    readonly allowanceMb: number;
    readonly validityLabel: string;
    readonly isActive: boolean;
    readonly isFeatured: boolean;
  }[];
}

export function AdminNetworksClient({
  databaseConfigured,
  initialNetworks,
}: {
  databaseConfigured: boolean;
  initialNetworks: readonly AdminNetworkRow[];
}) {
  const [networks, setNetworks] = useState<readonly AdminNetworkRow[]>(initialNetworks);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [formState, setFormState] = useState({
    displayName: '',
    slug: '',
    logoRef: '',
    brandColorHex: '#101D3A',
    sortOrder: '1',
    isActive: true,
    isInMaintenance: false,
    maintenanceMessage: '',
  });

  const activeCount = networks.filter((n) => n.isActive && !n.isInMaintenance).length;
  const maintenanceCount = networks.filter((n) => n.isInMaintenance).length;
  const totalBundles = networks.reduce((sum, n) => sum + n.stats.totalBundles, 0);

  async function reloadNetworks() {
    setRefreshing(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/admin/networks', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Failed to refresh networks.');
      }
      setNetworks(json.data.networks);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to refresh networks.');
    } finally {
      setRefreshing(false);
    }
  }

  function startEdit(network: AdminNetworkRow) {
    setEditingId(network.id);
    setErrorMessage(null);
    setSuccessMessage(null);
    setFormState({
      displayName: network.displayName,
      slug: network.slug,
      logoRef: network.logoRef ?? '',
      brandColorHex: network.brandColorHex,
      sortOrder: String(network.sortOrder),
      isActive: network.isActive,
      isInMaintenance: network.isInMaintenance,
      maintenanceMessage: network.maintenanceMessage ?? '',
    });
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const sortOrderNum = Number(formState.sortOrder);
      if (!Number.isInteger(sortOrderNum) || sortOrderNum < 0) {
        throw new Error('Sort order must be a non-negative integer.');
      }

      const res = await fetch(`/api/admin/networks/${editingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: formState.displayName.trim(),
          slug: formState.slug.trim(),
          logoRef: formState.logoRef.trim() || null,
          brandColorHex: formState.brandColorHex.trim(),
          sortOrder: sortOrderNum,
          isActive: formState.isActive,
          isInMaintenance: formState.isInMaintenance,
          maintenanceMessage: formState.maintenanceMessage.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Failed to update network configuration.');
      }

      await reloadNetworks();
      setSuccessMessage('Network configuration saved and public catalogue cache invalidated.');
      setEditingId(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save network changes.');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickToggle(
    network: AdminNetworkRow,
    patch: { isActive?: boolean; isInMaintenance?: boolean },
  ) {
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/admin/networks/${network.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Unable to update network status.');
      }
      await reloadNetworks();
      setSuccessMessage(`${network.displayName} status updated.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to toggle network status.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          label="Supported Nigerian MNOs"
          value={String(networks.length)}
          caption="MTN, Airtel, Glo & 9mobile"
        />
        <StatMetric
          label="Operational Networks"
          value={String(activeCount)}
          caption="Active and open for quoting"
        />
        <StatMetric
          label="Maintenance Mode"
          value={String(maintenanceCount)}
          caption="Blocked from new orders"
        />
        <StatMetric
          label="Catalogued Active SKUs"
          value={String(totalBundles)}
          caption="Non-archived network plans"
        />
      </div>

      {!databaseConfigured ? (
        <Card>
          <CardContent className="p-6 text-sm text-slate-600">
            PostgreSQL is not configured in this environment. Configure{' '}
            <code className="font-mono">DATABASE_URL</code> and run migrations to manage live
            network records.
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

      {editingId ? (
        <Card>
          <CardHeader>
            <CardTitle>Edit Network Configuration</CardTitle>
            <CardDescription>
              Updates apply immediately across Customer and Reseller catalogues and invalidate the
              public cache.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2">
              <FormField id="net-display-name" label="Display Name" required>
                <Input
                  id="net-display-name"
                  value={formState.displayName}
                  onChange={(e) => setFormState((s) => ({ ...s, displayName: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="net-slug" label="URL Slug" required>
                <Input
                  id="net-slug"
                  value={formState.slug}
                  onChange={(e) => setFormState((s) => ({ ...s, slug: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="net-color" label="Brand Colour Hex" required>
                <Input
                  id="net-color"
                  value={formState.brandColorHex}
                  onChange={(e) => setFormState((s) => ({ ...s, brandColorHex: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="net-order" label="Display Order" required>
                <Input
                  id="net-order"
                  type="number"
                  min={0}
                  value={formState.sortOrder}
                  onChange={(e) => setFormState((s) => ({ ...s, sortOrder: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="net-logo" label="Logo Reference">
                <Input
                  id="net-logo"
                  value={formState.logoRef}
                  onChange={(e) => setFormState((s) => ({ ...s, logoRef: e.target.value }))}
                  placeholder="mno:mtn"
                />
              </FormField>
              <div className="flex flex-col justify-end gap-3 pb-1">
                <label className="flex items-center gap-2 text-sm text-[#101D3A]">
                  <input
                    type="checkbox"
                    checked={formState.isActive}
                    onChange={(e) => setFormState((s) => ({ ...s, isActive: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Network Active</span>
                </label>
                <label className="flex items-center gap-2 text-sm text-[#101D3A]">
                  <input
                    type="checkbox"
                    checked={formState.isInMaintenance}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, isInMaintenance: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Maintenance Mode (blocks availability)</span>
                </label>
              </div>
              <div className="sm:col-span-2">
                <FormField id="net-maint-msg" label="Maintenance Notice (optional)">
                  <Textarea
                    id="net-maint-msg"
                    value={formState.maintenanceMessage}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, maintenanceMessage: e.target.value }))
                    }
                    placeholder="Optional carrier downtime message displayed to customers and resellers."
                  />
                </FormField>
              </div>
              <div className="flex items-center gap-2 sm:col-span-2">
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>Save Network Changes</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingId(null)}
                  disabled={saving}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Nigerian Mobile Network Governance</CardTitle>
            <CardDescription>
              Control network availability, maintenance windows, branding metadata, and inspect
              associated data bundle statistics.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={reloadNetworks}
            disabled={!databaseConfigured || refreshing}
          >
            {refreshing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            <span>Refresh</span>
          </Button>
        </CardHeader>
        <CardContent>
          {networks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No network records loaded yet.
            </div>
          ) : (
            <div className="space-y-4">
              {networks.map((net) => {
                const isExpanded = expandedId === net.id;
                return (
                  <div key={net.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5 shadow-xs">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <NetworkLogo network={net.code} size="sm" variant="icon" />
                          <h3 className="text-base font-bold text-[#101D3A] dark:text-white">
                            {net.displayName}
                          </h3>
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            {net.code} · /{net.slug} · Order #{net.sortOrder}
                          </span>
                          <StatusIndicator
                            tone={
                              !net.isActive
                                ? 'error'
                                : net.isInMaintenance
                                  ? 'warning'
                                  : 'success'
                            }
                            label={
                              !net.isActive
                                ? 'Deactivated'
                                : net.isInMaintenance
                                  ? 'Maintenance'
                                  : 'Active'
                            }
                          />
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          Total plans: {net.stats.totalBundles} · Active: {net.stats.activeBundles}{' '}
                          · Inactive: {net.stats.inactiveBundles} · Featured:{' '}
                          {net.stats.featuredBundles} · Updated {formatDateWAT(net.updatedAt)}
                        </p>
                        {net.isInMaintenance && net.maintenanceMessage ? (
                          <p className="text-xs text-amber-700 dark:text-amber-400">
                            Maintenance notice: {net.maintenanceMessage}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => startEdit(net)}
                          disabled={saving}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            handleQuickToggle(net, { isInMaintenance: !net.isInMaintenance })
                          }
                          disabled={saving}
                        >
                          {net.isInMaintenance ? 'Exit Maintenance' : 'Enter Maintenance'}
                        </Button>
                        <Button
                          type="button"
                          variant={net.isActive ? 'outline' : 'primary'}
                          size="sm"
                          onClick={() => handleQuickToggle(net, { isActive: !net.isActive })}
                          disabled={saving}
                        >
                          {net.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setExpandedId(isExpanded ? null : net.id)}
                        >
                          {isExpanded ? 'Hide Plans' : `View Plans (${net.stats.totalBundles})`}
                        </Button>
                      </div>
                    </div>

                    {isExpanded ? (
                      <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                        {net.associatedBundles.length === 0 ? (
                          <div className="bg-slate-50 p-4 text-xs text-slate-600">
                            No bundles created for {net.displayName} yet. Add bundles in Catalogue
                            &amp; Pricing.
                          </div>
                        ) : (
                          <table className="w-full border-collapse text-left text-xs">
                            <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                              <tr>
                                <th className="px-3 py-2.5">SKU</th>
                                <th className="px-3 py-2.5">Bundle</th>
                                <th className="px-3 py-2.5">Category</th>
                                <th className="px-3 py-2.5">Allowance</th>
                                <th className="px-3 py-2.5">Validity</th>
                                <th className="px-3 py-2.5">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {net.associatedBundles.map((b) => (
                                <tr key={b.id}>
                                  <td className="px-3 py-2 font-mono text-[#101D3A]">{b.sku}</td>
                                  <td className="px-3 py-2 text-slate-700">{b.name}</td>
                                  <td className="px-3 py-2 font-mono text-slate-600">
                                    {b.category}
                                  </td>
                                  <td className="px-3 py-2 font-mono tabular-nums text-slate-700">
                                    {formatDataAllowance(b.allowanceMb)}
                                  </td>
                                  <td className="px-3 py-2 text-slate-600">{b.validityLabel}</td>
                                  <td className="px-3 py-2">
                                    <StatusIndicator
                                      tone={b.isActive ? 'success' : 'neutral'}
                                      label={b.isActive ? 'Active' : 'Inactive'}
                                    />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
