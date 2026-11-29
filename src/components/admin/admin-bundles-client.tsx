'use client';

import { useCallback, useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  CheckCircle2,
  History,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Star,
  Tag,
} from 'lucide-react';
import {
  formatDataAllowance,
  formatDateWAT,
  formatNairaFromKobo,
  parseNairaInputToKobo,
} from '@/lib/utils/currency';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input, Select, Textarea } from '@/components/ui/input';
import { StatMetric } from '@/components/ui/stat-metric';
import { StatusIndicator } from '@/components/ui/status-badge';
import type { ResellerTierCode } from '@/types/domain';

export interface AdminBundleRow {
  readonly id: string;
  readonly networkId: string;
  readonly networkCode: string;
  readonly networkName: string;
  readonly sku: string;
  readonly name: string;
  readonly category: string;
  readonly allowanceMb: number;
  readonly validityDays: number;
  readonly validityLabel: string;
  readonly description: string | null;
  readonly isActive: boolean;
  readonly isArchived: boolean;
  readonly isFeatured: boolean;
  readonly displayOrder: number;
  readonly orderReferenceCount: number;
  readonly effectiveCustomerPriceKobo: number;
  readonly effectiveResellerPriceKobo: number;
  readonly pricingConfig: {
    readonly id: string;
    readonly customerPriceKobo: number;
    readonly resellerPriceKobo: number;
    readonly promoCustomerPriceKobo: number | null;
    readonly promoResellerPriceKobo: number | null;
    readonly promoStartsAt: string | null;
    readonly promoEndsAt: string | null;
    readonly isPromoActive: boolean;
    readonly minResellerTier: string | null;
    readonly minSellingPriceKobo: number;
    readonly effectiveFrom: string;
    readonly effectiveTo: string | null;
    readonly version: number;
  } | null;
}

export interface AdminNetworkOption {
  readonly id: string;
  readonly code: string;
  readonly displayName: string;
}

export interface AdminCategoryOption {
  readonly id: string;
  readonly code: string;
  readonly name: string;
}

export interface AdminPricingRuleRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly scope: 'GLOBAL' | 'NETWORK' | 'BUNDLE';
  readonly networkId: string | null;
  readonly dataBundleId: string | null;
  readonly targetRole: 'CUSTOMER' | 'RESELLER' | 'ADMIN';
  readonly resellerTier: string | null;
  readonly markupType: 'FIXED_KOBO' | 'PERCENTAGE_BPS';
  readonly fixedMarkupKobo: number;
  readonly percentageMarkupBps: number;
  readonly minSellingPriceKobo: number;
  readonly priority: number;
  readonly isActive: boolean;
  readonly version: number;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
}

export interface AdminPricingHistoryRow {
  readonly id: string;
  readonly dataBundleId: string | null;
  readonly bundleSku: string | null;
  readonly bundleName: string | null;
  readonly priceType: string;
  readonly previousPriceKobo: number | null;
  readonly newPriceKobo: number | null;
  readonly adminName: string;
  readonly adminEmail: string;
  readonly reason: string;
  readonly createdAt: string;
}

type AdminTab = 'bundles' | 'pricing' | 'history';
type BulkActionType = 'ACTIVATE' | 'DEACTIVATE' | 'ARCHIVE' | 'RESTORE' | 'FEATURE' | 'UNFEATURE';

function koboToInputNaira(kobo: number | null | undefined): string {
  if (kobo === null || kobo === undefined) return '';
  const whole = Math.floor(kobo / 100);
  const frac = kobo % 100;
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, '0')}`;
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 16);
}

export function AdminBundlesClient({
  databaseConfigured,
  initialBundles,
  initialPagination,
  networks,
  initialCategories,
  initialRules,
  initialHistory,
}: {
  databaseConfigured: boolean;
  initialBundles: readonly AdminBundleRow[];
  initialPagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
  networks: readonly AdminNetworkOption[];
  initialCategories: readonly AdminCategoryOption[];
  initialRules: readonly AdminPricingRuleRow[];
  initialHistory: readonly AdminPricingHistoryRow[];
}) {
  const [activeTab, setActiveTab] = useState<AdminTab>('bundles');
  const [bundles, setBundles] = useState<readonly AdminBundleRow[]>(initialBundles);
  const [pagination, setPagination] = useState(initialPagination);
  const [categories, setCategories] = useState<readonly AdminCategoryOption[]>(initialCategories);
  const [rules, setRules] = useState<readonly AdminPricingRuleRow[]>(initialRules);
  const [history, setHistory] = useState<readonly AdminPricingHistoryRow[]>(initialHistory);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [networkFilter, setNetworkFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(false);

  // Selection & Bulk confirmation
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingBulkAction, setPendingBulkAction] = useState<BulkActionType | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);

  // Feedback
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Create / Edit Bundle panels
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [editingBundle, setEditingBundle] = useState<AdminBundleRow | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Category creation state
  const [newCategoryCode, setNewCategoryCode] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');

  // Create bundle form state
  const [createForm, setCreateForm] = useState({
    networkId: networks[0]?.id ?? '',
    sku: '',
    name: '',
    category: initialCategories[0]?.code ?? 'SME',
    allowanceMb: '1024',
    validityDays: '30',
    validityLabel: '30 Days',
    description: '',
    displayOrder: '10',
    isActive: true,
    isFeatured: false,
    customerNaira: '320',
    resellerNaira: '285',
    minSellingNaira: '200',
    minResellerTier: '' as '' | ResellerTierCode,
    reason: 'Initial catalogue tariff setup',
  });

  // Edit bundle metadata state
  const [editForm, setEditForm] = useState({
    networkId: '',
    name: '',
    category: '',
    allowanceMb: '',
    validityDays: '',
    validityLabel: '',
    description: '',
    displayOrder: '0',
    isActive: true,
    isFeatured: false,
  });

  // Pricing editor state
  const [pricingBundleId, setPricingBundleId] = useState<string>(initialBundles[0]?.id ?? '');
  const [pricingForm, setPricingForm] = useState(() => {
    const first = initialBundles[0];
    return {
      customerNaira: koboToInputNaira(first?.pricingConfig?.customerPriceKobo ?? 32000),
      resellerNaira: koboToInputNaira(first?.pricingConfig?.resellerPriceKobo ?? 28500),
      promoCustomerNaira: koboToInputNaira(first?.pricingConfig?.promoCustomerPriceKobo),
      promoResellerNaira: koboToInputNaira(first?.pricingConfig?.promoResellerPriceKobo),
      isPromoActive: first?.pricingConfig?.isPromoActive ?? false,
      promoStartsAt: toDatetimeLocalValue(first?.pricingConfig?.promoStartsAt),
      promoEndsAt: toDatetimeLocalValue(first?.pricingConfig?.promoEndsAt),
      minResellerTier: (first?.pricingConfig?.minResellerTier ?? '') as '' | ResellerTierCode,
      minSellingNaira: koboToInputNaira(first?.pricingConfig?.minSellingPriceKobo ?? 0),
      effectiveFrom: '',
      effectiveTo: toDatetimeLocalValue(first?.pricingConfig?.effectiveTo),
      reason: '',
    };
  });

  // Markup rule form state
  const [ruleForm, setRuleForm] = useState({
    code: '',
    name: '',
    scope: 'NETWORK' as 'GLOBAL' | 'NETWORK' | 'BUNDLE',
    networkId: networks[0]?.id ?? '',
    dataBundleId: initialBundles[0]?.id ?? '',
    targetRole: 'CUSTOMER' as 'CUSTOMER' | 'RESELLER',
    resellerTier: '' as '' | ResellerTierCode,
    markupType: 'FIXED_KOBO' as 'FIXED_KOBO' | 'PERCENTAGE_BPS',
    fixedMarkupNaira: '0',
    percentagePercent: '0',
    minSellingNaira: '0',
    priority: '100',
    isActive: true,
    reason: '',
  });

  const fetchBundles = useCallback(
    async (page = 1, filters?: { network?: string; category?: string; status?: string; q?: string }) => {
      if (!databaseConfigured) return;
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const net = filters?.network ?? networkFilter;
        const cat = filters?.category ?? categoryFilter;
        const st = filters?.status ?? statusFilter;
        const q = filters?.q ?? searchInput;
        const qs = new URLSearchParams({
          page: String(page),
          pageSize: '24',
          network: net,
          category: cat,
          status: st,
          q: q.trim(),
        });
        const res = await fetch(`/api/admin/bundles?${qs.toString()}`, { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error?.message ?? 'Failed to load data bundles.');
        }
        setBundles(json.data.bundles);
        setPagination(json.data.pagination);
        setSelectedIds([]);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to fetch data bundles.');
      } finally {
        setIsLoading(false);
      }
    },
    [databaseConfigured, networkFilter, categoryFilter, statusFilter, searchInput],
  );

  const fetchPricingAndHistory = useCallback(async () => {
    if (!databaseConfigured) return;
    try {
      const res = await fetch('/api/admin/pricing?limit=50', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.ok) {
        setRules(json.data.rules);
        setHistory(json.data.history);
      }
    } catch {
      // Keep existing state if reload fails transiently
    }
  }, [databaseConfigured]);

  const activeBundleCount = useMemo(
    () => bundles.filter((b) => b.isActive && !b.isArchived).length,
    [bundles],
  );

  function selectBundleForPricing(bundleId: string) {
    setPricingBundleId(bundleId);
    const target = bundles.find((b) => b.id === bundleId);
    if (!target) return;
    setPricingForm({
      customerNaira: koboToInputNaira(target.pricingConfig?.customerPriceKobo ?? 0),
      resellerNaira: koboToInputNaira(target.pricingConfig?.resellerPriceKobo ?? 0),
      promoCustomerNaira: koboToInputNaira(target.pricingConfig?.promoCustomerPriceKobo),
      promoResellerNaira: koboToInputNaira(target.pricingConfig?.promoResellerPriceKobo),
      isPromoActive: target.pricingConfig?.isPromoActive ?? false,
      promoStartsAt: toDatetimeLocalValue(target.pricingConfig?.promoStartsAt),
      promoEndsAt: toDatetimeLocalValue(target.pricingConfig?.promoEndsAt),
      minResellerTier: (target.pricingConfig?.minResellerTier ?? '') as '' | ResellerTierCode,
      minSellingNaira: koboToInputNaira(target.pricingConfig?.minSellingPriceKobo ?? 0),
      effectiveFrom: '',
      effectiveTo: toDatetimeLocalValue(target.pricingConfig?.effectiveTo),
      reason: '',
    });
  }

  function openEditModal(bundle: AdminBundleRow) {
    setEditingBundle(bundle);
    setEditForm({
      networkId: bundle.networkId,
      name: bundle.name,
      category: bundle.category,
      allowanceMb: String(bundle.allowanceMb),
      validityDays: String(bundle.validityDays),
      validityLabel: bundle.validityLabel,
      description: bundle.description ?? '',
      displayOrder: String(bundle.displayOrder),
      isActive: bundle.isActive,
      isFeatured: bundle.isFeatured,
    });
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch('/api/admin/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: newCategoryCode.trim().toUpperCase(),
          name: newCategoryName.trim(),
          description: newCategoryDesc.trim() || null,
          sortOrder: categories.length + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Failed to create category.');
      }
      setCategories((prev) => [...prev, json.data.category]);
      setNewCategoryCode('');
      setNewCategoryName('');
      setNewCategoryDesc('');
      setShowCategoryForm(false);
      setSuccessMessage(`Bundle category "${json.data.category.code}" created.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to create category.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateBundle(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const customerPriceKobo = parseNairaInputToKobo(createForm.customerNaira);
      const resellerPriceKobo = parseNairaInputToKobo(createForm.resellerNaira);
      const minSellingPriceKobo = parseNairaInputToKobo(createForm.minSellingNaira || '0');

      const res = await fetch('/api/admin/bundles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          networkId: createForm.networkId,
          sku: createForm.sku.trim().toUpperCase(),
          name: createForm.name.trim(),
          category: createForm.category,
          allowanceMb: Number(createForm.allowanceMb),
          validityDays: Number(createForm.validityDays),
          validityLabel: createForm.validityLabel.trim(),
          description: createForm.description.trim() || null,
          displayOrder: Number(createForm.displayOrder) || 0,
          isActive: createForm.isActive,
          isFeatured: createForm.isFeatured,
          customerPriceKobo,
          resellerPriceKobo,
          minSellingPriceKobo,
          minResellerTier: createForm.minResellerTier || null,
          reason: createForm.reason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Failed to create data bundle.');
      }

      await fetchBundles(1);
      await fetchPricingAndHistory();
      setShowCreateForm(false);
      setCreateForm((prev) => ({ ...prev, sku: '', name: '', description: '' }));
      setSuccessMessage(`Bundle ${json.data.bundle.sku} created with initial pricing audit log.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to create bundle.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveBundleMetadata(e: FormEvent) {
    e.preventDefault();
    if (!editingBundle) return;
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/admin/bundles/${editingBundle.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          networkId: editForm.networkId,
          name: editForm.name.trim(),
          category: editForm.category,
          allowanceMb: Number(editForm.allowanceMb),
          validityDays: Number(editForm.validityDays),
          validityLabel: editForm.validityLabel.trim(),
          description: editForm.description.trim() || null,
          displayOrder: Number(editForm.displayOrder) || 0,
          isActive: editForm.isActive,
          isFeatured: editForm.isFeatured,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Failed to update bundle.');
      }
      await fetchBundles(pagination.page);
      setEditingBundle(null);
      setSuccessMessage(`Bundle ${json.data.bundle.sku} updated.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to update bundle.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSafeArchive(bundle: AdminBundleRow) {
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/admin/bundles/${bundle.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Failed to archive bundle.');
      }
      await fetchBundles(pagination.page);
      setSuccessMessage(json.data.message);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to archive bundle.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleExecuteBulkAction() {
    if (!pendingBulkAction || selectedIds.length === 0) return;
    setBulkLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch('/api/admin/bundles/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bundleIds: selectedIds,
          action: pendingBulkAction,
          confirmed: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Bulk action failed.');
      }
      await fetchBundles(pagination.page);
      setSuccessMessage(
        `Bulk action ${json.data.action} applied to ${json.data.affectedCount} bundle(s).`,
      );
      setPendingBulkAction(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to execute bulk action.');
    } finally {
      setBulkLoading(false);
    }
  }

  async function handleSaveBundlePricing(e: FormEvent) {
    e.preventDefault();
    if (!pricingBundleId) return;
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const customerPriceKobo = parseNairaInputToKobo(pricingForm.customerNaira);
      const resellerPriceKobo = parseNairaInputToKobo(pricingForm.resellerNaira);
      const minSellingPriceKobo = parseNairaInputToKobo(pricingForm.minSellingNaira || '0');
      const promoCustomerPriceKobo = pricingForm.promoCustomerNaira.trim()
        ? parseNairaInputToKobo(pricingForm.promoCustomerNaira)
        : null;
      const promoResellerPriceKobo = pricingForm.promoResellerNaira.trim()
        ? parseNairaInputToKobo(pricingForm.promoResellerNaira)
        : null;

      const res = await fetch('/api/admin/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_BUNDLE_PRICING',
          payload: {
            dataBundleId: pricingBundleId,
            customerPriceKobo,
            resellerPriceKobo,
            promoCustomerPriceKobo,
            promoResellerPriceKobo,
            promoStartsAt: pricingForm.promoStartsAt
              ? new Date(pricingForm.promoStartsAt).toISOString()
              : null,
            promoEndsAt: pricingForm.promoEndsAt
              ? new Date(pricingForm.promoEndsAt).toISOString()
              : null,
            isPromoActive: pricingForm.isPromoActive,
            minResellerTier: pricingForm.minResellerTier || null,
            minSellingPriceKobo,
            effectiveFrom: pricingForm.effectiveFrom
              ? new Date(pricingForm.effectiveFrom).toISOString()
              : undefined,
            effectiveTo: pricingForm.effectiveTo
              ? new Date(pricingForm.effectiveTo).toISOString()
              : null,
            reason: pricingForm.reason.trim(),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Failed to update bundle pricing.');
      }

      await fetchBundles(pagination.page);
      await fetchPricingAndHistory();
      setPricingForm((p) => ({ ...p, reason: '' }));
      setSuccessMessage(
        `Saved bundle pricing v${json.data.pricingConfig.version} and logged pricing history.`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save pricing configuration.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSavePricingRule(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const fixedMarkupKobo =
        ruleForm.markupType === 'FIXED_KOBO'
          ? parseNairaInputToKobo(ruleForm.fixedMarkupNaira || '0')
          : 0;
      const pctFloat = Number(ruleForm.percentagePercent || '0');
      const percentageMarkupBps =
        ruleForm.markupType === 'PERCENTAGE_BPS' ? Math.round(pctFloat * 100) : 0;
      const minSellingPriceKobo = parseNairaInputToKobo(ruleForm.minSellingNaira || '0');

      const res = await fetch('/api/admin/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPSERT_PRICING_RULE',
          payload: {
            code: ruleForm.code.trim().toUpperCase(),
            name: ruleForm.name.trim(),
            scope: ruleForm.scope,
            networkId: ruleForm.scope === 'NETWORK' ? ruleForm.networkId : null,
            dataBundleId: ruleForm.scope === 'BUNDLE' ? ruleForm.dataBundleId : null,
            targetRole: ruleForm.targetRole,
            resellerTier: ruleForm.targetRole === 'RESELLER' ? ruleForm.resellerTier || null : null,
            markupType: ruleForm.markupType,
            fixedMarkupKobo,
            percentageMarkupBps,
            minSellingPriceKobo,
            priority: Number(ruleForm.priority) || 100,
            isActive: ruleForm.isActive,
            reason: ruleForm.reason.trim(),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? 'Failed to save pricing rule.');
      }

      await fetchBundles(pagination.page);
      await fetchPricingAndHistory();
      setRuleForm((r) => ({ ...r, code: '', name: '', reason: '' }));
      setSuccessMessage(`Saved pricing rule ${json.data.pricingRule.code}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save pricing rule.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatMetric
          label="Filtered Catalogue Plans"
          value={String(pagination.totalItems)}
          caption="Stored in PostgreSQL"
        />
        <StatMetric
          label="Active on Current Page"
          value={String(activeBundleCount)}
          caption="Available for server quoting"
        />
        <StatMetric
          label="Dynamic Markup Rules"
          value={String(rules.filter((r) => r.isActive).length)}
          caption="Global, network, or bundle rules"
        />
        <StatMetric
          label="Bundle Categories"
          value={String(categories.length)}
          caption="SME, CG, Gifting & custom"
        />
      </div>

      {!databaseConfigured ? (
        <Card>
          <CardContent className="p-6 text-sm text-slate-600">
            PostgreSQL is not configured in this environment. Configure{' '}
            <code className="font-mono">DATABASE_URL</code> and run migrations to manage bundles and
            pricing rules.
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('bundles')}
            className={`cursor-pointer rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'bundles'
                ? 'bg-white text-[#101D3A] shadow-xs'
                : 'text-slate-600 hover:text-[#101D3A]'
            }`}
          >
            Bundles &amp; Categories
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pricing')}
            className={`cursor-pointer rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'pricing'
                ? 'bg-white text-[#101D3A] shadow-xs'
                : 'text-slate-600 hover:text-[#101D3A]'
            }`}
          >
            Pricing &amp; Markup Rules
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`cursor-pointer rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'history'
                ? 'bg-white text-[#101D3A] shadow-xs'
                : 'text-slate-600 hover:text-[#101D3A]'
            }`}
          >
            Pricing History ({history.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowCategoryForm((v) => !v)}
            disabled={!databaseConfigured}
          >
            <Tag className="h-3.5 w-3.5" />
            <span>New Category</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setActiveTab('bundles');
              setShowCreateForm((v) => !v);
            }}
            disabled={!databaseConfigured}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Bundle</span>
          </Button>
        </div>
      </div>

      {showCategoryForm ? (
        <Card>
          <CardHeader>
            <CardTitle>Create Bundle Category</CardTitle>
            <CardDescription>
              Add a custom plan classification alongside SME, Corporate Gifting, Gifting, and Direct
              Data.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateCategory} className="grid gap-4 sm:grid-cols-3">
              <FormField id="cat-code" label="Category Code" required>
                <Input
                  id="cat-code"
                  value={newCategoryCode}
                  onChange={(e) => setNewCategoryCode(e.target.value)}
                  placeholder="WEEKEND_PROMO"
                  required
                />
              </FormField>
              <FormField id="cat-name" label="Display Name" required>
                <Input
                  id="cat-name"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Weekend Promo"
                  required
                />
              </FormField>
              <FormField id="cat-desc" label="Description">
                <Input
                  id="cat-desc"
                  value={newCategoryDesc}
                  onChange={(e) => setNewCategoryDesc(e.target.value)}
                  placeholder="Optional summary"
                />
              </FormField>
              <div className="flex items-center gap-2 sm:col-span-3">
                <Button type="submit" size="sm" disabled={submitting}>
                  Save Category
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCategoryForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'bundles' && showCreateForm ? (
        <Card>
          <CardHeader>
            <CardTitle>Create Data Bundle &amp; Initial Pricing</CardTitle>
            <CardDescription>
              Stores bundle metadata in PostgreSQL and records immutable initial pricing history
              entries in integer kobo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateBundle} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField id="cb-net" label="Network" required>
                <Select
                  id="cb-net"
                  value={createForm.networkId}
                  onChange={(e) => setCreateForm((s) => ({ ...s, networkId: e.target.value }))}
                >
                  {networks.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.displayName} ({n.code})
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField id="cb-sku" label="Unique SKU" required>
                <Input
                  id="cb-sku"
                  value={createForm.sku}
                  onChange={(e) => setCreateForm((s) => ({ ...s, sku: e.target.value }))}
                  placeholder="MTN-SME-1GB-30D"
                  required
                />
              </FormField>
              <FormField id="cb-name" label="Bundle Name" required>
                <Input
                  id="cb-name"
                  value={createForm.name}
                  onChange={(e) => setCreateForm((s) => ({ ...s, name: e.target.value }))}
                  placeholder="MTN 1GB SME Data"
                  required
                />
              </FormField>
              <FormField id="cb-cat" label="Category" required>
                <Select
                  id="cb-cat"
                  value={createForm.category}
                  onChange={(e) => setCreateForm((s) => ({ ...s, category: e.target.value }))}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField id="cb-mb" label="Allowance (MB)" required>
                <Input
                  id="cb-mb"
                  type="number"
                  min={1}
                  value={createForm.allowanceMb}
                  onChange={(e) => setCreateForm((s) => ({ ...s, allowanceMb: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="cb-days" label="Validity Days" required>
                <Input
                  id="cb-days"
                  type="number"
                  min={1}
                  value={createForm.validityDays}
                  onChange={(e) => setCreateForm((s) => ({ ...s, validityDays: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="cb-vlabel" label="Validity Label" required>
                <Input
                  id="cb-vlabel"
                  value={createForm.validityLabel}
                  onChange={(e) => setCreateForm((s) => ({ ...s, validityLabel: e.target.value }))}
                  placeholder="30 Days"
                  required
                />
              </FormField>
              <FormField id="cb-cust" label="Customer Retail Price (NGN)" required>
                <Input
                  id="cb-cust"
                  value={createForm.customerNaira}
                  onChange={(e) => setCreateForm((s) => ({ ...s, customerNaira: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="cb-reseller" label="Reseller Wholesale Price (NGN)" required>
                <Input
                  id="cb-reseller"
                  value={createForm.resellerNaira}
                  onChange={(e) => setCreateForm((s) => ({ ...s, resellerNaira: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="cb-floor" label="Minimum Selling Price Floor (NGN)">
                <Input
                  id="cb-floor"
                  value={createForm.minSellingNaira}
                  onChange={(e) =>
                    setCreateForm((s) => ({ ...s, minSellingNaira: e.target.value }))
                  }
                />
              </FormField>
              <FormField id="cb-tier" label="Minimum Reseller Tier">
                <Select
                  id="cb-tier"
                  value={createForm.minResellerTier}
                  onChange={(e) =>
                    setCreateForm((s) => ({
                      ...s,
                      minResellerTier: e.target.value as '' | ResellerTierCode,
                    }))
                  }
                >
                  <option value="">All Approved Resellers</option>
                  <option value="STANDARD">STANDARD</option>
                  <option value="WHOLESALE_PLUS">WHOLESALE_PLUS</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </Select>
              </FormField>
              <FormField id="cb-order" label="Display Order">
                <Input
                  id="cb-order"
                  type="number"
                  min={0}
                  value={createForm.displayOrder}
                  onChange={(e) => setCreateForm((s) => ({ ...s, displayOrder: e.target.value }))}
                />
              </FormField>
              <div className="sm:col-span-2">
                <FormField id="cb-desc" label="Description (optional)">
                  <Input
                    id="cb-desc"
                    value={createForm.description}
                    onChange={(e) => setCreateForm((s) => ({ ...s, description: e.target.value }))}
                    placeholder="Works across 4G/5G devices."
                  />
                </FormField>
              </div>
              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="flex items-center gap-2 text-sm text-[#101D3A]">
                  <input
                    type="checkbox"
                    checked={createForm.isActive}
                    onChange={(e) => setCreateForm((s) => ({ ...s, isActive: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Active Immediately</span>
                </label>
                <label className="flex items-center gap-2 text-sm text-[#101D3A]">
                  <input
                    type="checkbox"
                    checked={createForm.isFeatured}
                    onChange={(e) => setCreateForm((s) => ({ ...s, isFeatured: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Mark as Featured</span>
                </label>
              </div>
              <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
                <Button type="submit" disabled={submitting}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>Create Bundle</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'bundles' && editingBundle ? (
        <Card>
          <CardHeader>
            <CardTitle>Edit Bundle: {editingBundle.sku}</CardTitle>
            <CardDescription>
              Edit bundle metadata, category, validity, display order, featured flag, or active
              state.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSaveBundleMetadata}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <FormField id="eb-net" label="Network" required>
                <Select
                  id="eb-net"
                  value={editForm.networkId}
                  onChange={(e) => setEditForm((s) => ({ ...s, networkId: e.target.value }))}
                >
                  {networks.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.displayName}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField id="eb-name" label="Bundle Name" required>
                <Input
                  id="eb-name"
                  value={editForm.name}
                  onChange={(e) => setEditForm((s) => ({ ...s, name: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="eb-cat" label="Category" required>
                <Select
                  id="eb-cat"
                  value={editForm.category}
                  onChange={(e) => setEditForm((s) => ({ ...s, category: e.target.value }))}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField id="eb-mb" label="Allowance (MB)" required>
                <Input
                  id="eb-mb"
                  type="number"
                  min={1}
                  value={editForm.allowanceMb}
                  onChange={(e) => setEditForm((s) => ({ ...s, allowanceMb: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="eb-days" label="Validity Days" required>
                <Input
                  id="eb-days"
                  type="number"
                  min={1}
                  value={editForm.validityDays}
                  onChange={(e) => setEditForm((s) => ({ ...s, validityDays: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="eb-vlabel" label="Validity Label" required>
                <Input
                  id="eb-vlabel"
                  value={editForm.validityLabel}
                  onChange={(e) => setEditForm((s) => ({ ...s, validityLabel: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="eb-order" label="Display Order">
                <Input
                  id="eb-order"
                  type="number"
                  min={0}
                  value={editForm.displayOrder}
                  onChange={(e) => setEditForm((s) => ({ ...s, displayOrder: e.target.value }))}
                />
              </FormField>
              <FormField id="eb-desc" label="Description">
                <Input
                  id="eb-desc"
                  value={editForm.description}
                  onChange={(e) => setEditForm((s) => ({ ...s, description: e.target.value }))}
                />
              </FormField>
              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="flex items-center gap-2 text-sm text-[#101D3A]">
                  <input
                    type="checkbox"
                    checked={editForm.isActive}
                    onChange={(e) => setEditForm((s) => ({ ...s, isActive: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Active</span>
                </label>
                <label className="flex items-center gap-2 text-sm text-[#101D3A]">
                  <input
                    type="checkbox"
                    checked={editForm.isFeatured}
                    onChange={(e) => setEditForm((s) => ({ ...s, isFeatured: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Featured</span>
                </label>
              </div>
              <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
                <Button type="submit" disabled={submitting}>
                  Save Bundle
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingBundle(null)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'bundles' ? (
        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle>Data Bundle Catalogue</CardTitle>
                <CardDescription>
                  Manage bundle status, featured flags, safe archival, and bulk updates with
                  explicit confirmation.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  aria-label="Filter by network"
                  value={networkFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setNetworkFilter(next);
                    void fetchBundles(1, { network: next });
                  }}
                  className="w-auto min-w-[130px]"
                >
                  <option value="ALL">All Networks</option>
                  {networks.map((n) => (
                    <option key={n.id} value={n.code}>
                      {n.code}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCategoryFilter(next);
                    void fetchBundles(1, { category: next });
                  }}
                  className="w-auto min-w-[140px]"
                >
                  <option value="ALL">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setStatusFilter(next);
                    void fetchBundles(1, { status: next });
                  }}
                  className="w-auto min-w-[130px]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="ARCHIVED">Archived</option>
                </Select>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void fetchBundles(1);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <Input
                    aria-label="Search SKU or name"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search SKU or plan..."
                    className="w-44"
                  />
                  <Button type="submit" variant="outline" size="sm" disabled={isLoading}>
                    <Search className="h-4 w-4" />
                  </Button>
                </form>
              </div>
            </div>

            {selectedIds.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="text-xs font-medium text-[#101D3A]">
                  {selectedIds.length} bundle(s) selected
                </span>
                {pendingBulkAction ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-amber-700">
                      Confirm bulk action: {pendingBulkAction}?
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleExecuteBulkAction}
                      disabled={bulkLoading}
                    >
                      {bulkLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      <span>Confirm</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPendingBulkAction(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      ['ACTIVATE', 'DEACTIVATE', 'FEATURE', 'UNFEATURE', 'ARCHIVE', 'RESTORE'] as const
                    ).map((action) => (
                      <Button
                        key={action}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setPendingBulkAction(action)}
                      >
                        {action}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4">
            {bundles.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                No bundles match the active filter. Click &ldquo;Create Bundle&rdquo; to add a
                data plan.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all bundles"
                          checked={selectedIds.length === bundles.length && bundles.length > 0}
                          onChange={(e) =>
                            setSelectedIds(e.target.checked ? bundles.map((b) => b.id) : [])
                          }
                        />
                      </th>
                      <th className="px-3 py-3">Network &amp; SKU</th>
                      <th className="px-3 py-3">Bundle</th>
                      <th className="px-3 py-3">Category</th>
                      <th className="px-3 py-3 text-right">Customer Rate</th>
                      <th className="px-3 py-3 text-right">Reseller Rate</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-3 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {bundles.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${b.sku}`}
                            checked={selectedIds.includes(b.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, b.id]
                                  : prev.filter((id) => id !== b.id),
                              )
                            }
                          />
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-[#101D3A]">{b.networkCode}</div>
                          <div className="font-mono text-[11px] text-slate-500">{b.sku}</div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5 font-medium text-[#101D3A]">
                            <span>{b.name}</span>
                            {b.isFeatured ? (
                              <Star className="h-3.5 w-3.5 text-amber-500" aria-label="Featured" />
                            ) : null}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {formatDataAllowance(b.allowanceMb)} · {b.validityLabel}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-600">{b.category}</td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-[#101D3A] tabular-nums">
                          {formatNairaFromKobo(b.effectiveCustomerPriceKobo)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-[#287BFF] tabular-nums">
                          {formatNairaFromKobo(b.effectiveResellerPriceKobo)}
                        </td>
                        <td className="px-3 py-3">
                          <StatusIndicator
                            tone={b.isArchived ? 'neutral' : b.isActive ? 'success' : 'warning'}
                            label={b.isArchived ? 'Archived' : b.isActive ? 'Active' : 'Inactive'}
                          />
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditModal(b)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                selectBundleForPricing(b.id);
                                setActiveTab('pricing');
                              }}
                            >
                              <span>Price</span>
                            </Button>
                            {!b.isArchived ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleSafeArchive(b)}
                              >
                                <Archive className="h-3.5 w-3.5" />
                                <span>Archive</span>
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {pagination.totalPages > 1 ? (
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pagination.page <= 1}
                    onClick={() => void fetchBundles(pagination.page - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => void fetchBundles(pagination.page + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'pricing' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Bundle Pricing, Promos &amp; Floors</CardTitle>
              <CardDescription>
                Configure retail/wholesale rates, promotional windows, minimum reseller tiers, and
                scheduled effective dates. All edits require an audit reason.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {bundles.length === 0 ? (
                <p className="text-sm text-slate-600">
                  Create a bundle first before configuring bundle-level pricing schedules.
                </p>
              ) : (
                <form onSubmit={handleSaveBundlePricing} className="space-y-4">
                  <FormField id="pr-bundle" label="Target Data Bundle" required>
                    <Select
                      id="pr-bundle"
                      value={pricingBundleId}
                      onChange={(e) => selectBundleForPricing(e.target.value)}
                    >
                      {bundles.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.networkCode} — {b.name} ({b.sku})
                        </option>
                      ))}
                    </Select>
                  </FormField>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField id="pr-cust" label="Customer Price (NGN)" required>
                      <Input
                        id="pr-cust"
                        value={pricingForm.customerNaira}
                        onChange={(e) =>
                          setPricingForm((p) => ({ ...p, customerNaira: e.target.value }))
                        }
                        required
                      />
                    </FormField>
                    <FormField id="pr-reseller" label="Reseller Price (NGN)" required>
                      <Input
                        id="pr-reseller"
                        value={pricingForm.resellerNaira}
                        onChange={(e) =>
                          setPricingForm((p) => ({ ...p, resellerNaira: e.target.value }))
                        }
                        required
                      />
                    </FormField>
                    <FormField id="pr-floor" label="Min Selling Price Floor (NGN)" required>
                      <Input
                        id="pr-floor"
                        value={pricingForm.minSellingNaira}
                        onChange={(e) =>
                          setPricingForm((p) => ({ ...p, minSellingNaira: e.target.value }))
                        }
                        required
                      />
                    </FormField>
                    <FormField id="pr-tier" label="Min Reseller Tier">
                      <Select
                        id="pr-tier"
                        value={pricingForm.minResellerTier}
                        onChange={(e) =>
                          setPricingForm((p) => ({
                            ...p,
                            minResellerTier: e.target.value as '' | ResellerTierCode,
                          }))
                        }
                      >
                        <option value="">All Approved Resellers</option>
                        <option value="STANDARD">STANDARD</option>
                        <option value="WHOLESALE_PLUS">WHOLESALE_PLUS</option>
                        <option value="ENTERPRISE">ENTERPRISE</option>
                      </Select>
                    </FormField>
                  </div>

                  <label className="flex items-center gap-2 text-sm font-medium text-[#101D3A]">
                    <input
                      type="checkbox"
                      checked={pricingForm.isPromoActive}
                      onChange={(e) =>
                        setPricingForm((p) => ({ ...p, isPromoActive: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Enable Promotional Pricing Window</span>
                  </label>

                  {pricingForm.isPromoActive ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField id="pr-pcust" label="Promo Customer Price (NGN)">
                        <Input
                          id="pr-pcust"
                          value={pricingForm.promoCustomerNaira}
                          onChange={(e) =>
                            setPricingForm((p) => ({ ...p, promoCustomerNaira: e.target.value }))
                          }
                        />
                      </FormField>
                      <FormField id="pr-preseller" label="Promo Reseller Price (NGN)">
                        <Input
                          id="pr-preseller"
                          value={pricingForm.promoResellerNaira}
                          onChange={(e) =>
                            setPricingForm((p) => ({ ...p, promoResellerNaira: e.target.value }))
                          }
                        />
                      </FormField>
                      <FormField id="pr-pstart" label="Promo Starts At (UTC)">
                        <Input
                          id="pr-pstart"
                          type="datetime-local"
                          value={pricingForm.promoStartsAt}
                          onChange={(e) =>
                            setPricingForm((p) => ({ ...p, promoStartsAt: e.target.value }))
                          }
                        />
                      </FormField>
                      <FormField id="pr-pend" label="Promo Ends At (UTC)">
                        <Input
                          id="pr-pend"
                          type="datetime-local"
                          value={pricingForm.promoEndsAt}
                          onChange={(e) =>
                            setPricingForm((p) => ({ ...p, promoEndsAt: e.target.value }))
                          }
                        />
                      </FormField>
                    </div>
                  ) : null}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField id="pr-efrom" label="Scheduled Effective From (optional)">
                      <Input
                        id="pr-efrom"
                        type="datetime-local"
                        value={pricingForm.effectiveFrom}
                        onChange={(e) =>
                          setPricingForm((p) => ({ ...p, effectiveFrom: e.target.value }))
                        }
                      />
                    </FormField>
                    <FormField id="pr-eto" label="Expires At (optional)">
                      <Input
                        id="pr-eto"
                        type="datetime-local"
                        value={pricingForm.effectiveTo}
                        onChange={(e) =>
                          setPricingForm((p) => ({ ...p, effectiveTo: e.target.value }))
                        }
                      />
                    </FormField>
                  </div>

                  <FormField id="pr-reason" label="Audit Reason" required>
                    <Textarea
                      id="pr-reason"
                      value={pricingForm.reason}
                      onChange={(e) => setPricingForm((p) => ({ ...p, reason: e.target.value }))}
                      placeholder="Explain why this price schedule is being updated (minimum 5 chars)."
                      required
                    />
                  </FormField>

                  <Button type="submit" disabled={submitting}>
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    <span>Save Bundle Pricing</span>
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Dynamic Markup Rule Editor</CardTitle>
                <CardDescription>
                  Create or update GLOBAL, NETWORK, or BUNDLE rules using fixed kobo or basis-point
                  percentage markups.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSavePricingRule} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField id="rl-code" label="Rule Code" required>
                      <Input
                        id="rl-code"
                        value={ruleForm.code}
                        onChange={(e) => setRuleForm((r) => ({ ...r, code: e.target.value }))}
                        placeholder="MTN-RETAIL-UPLIFT"
                        required
                      />
                    </FormField>
                    <FormField id="rl-name" label="Rule Name" required>
                      <Input
                        id="rl-name"
                        value={ruleForm.name}
                        onChange={(e) => setRuleForm((r) => ({ ...r, name: e.target.value }))}
                        placeholder="MTN Retail 2.5% Margin"
                        required
                      />
                    </FormField>
                    <FormField id="rl-scope" label="Scope" required>
                      <Select
                        id="rl-scope"
                        value={ruleForm.scope}
                        onChange={(e) =>
                          setRuleForm((r) => ({
                            ...r,
                            scope: e.target.value as 'GLOBAL' | 'NETWORK' | 'BUNDLE',
                          }))
                        }
                      >
                        <option value="GLOBAL">GLOBAL</option>
                        <option value="NETWORK">NETWORK</option>
                        <option value="BUNDLE">BUNDLE</option>
                      </Select>
                    </FormField>
                    <FormField id="rl-role" label="Target Role" required>
                      <Select
                        id="rl-role"
                        value={ruleForm.targetRole}
                        onChange={(e) =>
                          setRuleForm((r) => ({
                            ...r,
                            targetRole: e.target.value as 'CUSTOMER' | 'RESELLER',
                          }))
                        }
                      >
                        <option value="CUSTOMER">CUSTOMER</option>
                        <option value="RESELLER">RESELLER</option>
                      </Select>
                    </FormField>

                    {ruleForm.scope === 'NETWORK' ? (
                      <FormField id="rl-net" label="Target Network" required>
                        <Select
                          id="rl-net"
                          value={ruleForm.networkId}
                          onChange={(e) =>
                            setRuleForm((r) => ({ ...r, networkId: e.target.value }))
                          }
                        >
                          {networks.map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.displayName}
                            </option>
                          ))}
                        </Select>
                      </FormField>
                    ) : null}

                    {ruleForm.scope === 'BUNDLE' ? (
                      <FormField id="rl-bnd" label="Target Bundle" required>
                        <Select
                          id="rl-bnd"
                          value={ruleForm.dataBundleId}
                          onChange={(e) =>
                            setRuleForm((r) => ({ ...r, dataBundleId: e.target.value }))
                          }
                        >
                          {bundles.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.sku} — {b.name}
                            </option>
                          ))}
                        </Select>
                      </FormField>
                    ) : null}

                    <FormField id="rl-mtype" label="Markup Type" required>
                      <Select
                        id="rl-mtype"
                        value={ruleForm.markupType}
                        onChange={(e) =>
                          setRuleForm((r) => ({
                            ...r,
                            markupType: e.target.value as 'FIXED_KOBO' | 'PERCENTAGE_BPS',
                          }))
                        }
                      >
                        <option value="FIXED_KOBO">Fixed NGN Markup</option>
                        <option value="PERCENTAGE_BPS">Percentage Markup (%)</option>
                      </Select>
                    </FormField>

                    {ruleForm.markupType === 'FIXED_KOBO' ? (
                      <FormField id="rl-fixed" label="Fixed Markup (NGN)">
                        <Input
                          id="rl-fixed"
                          value={ruleForm.fixedMarkupNaira}
                          onChange={(e) =>
                            setRuleForm((r) => ({ ...r, fixedMarkupNaira: e.target.value }))
                          }
                        />
                      </FormField>
                    ) : (
                      <FormField id="rl-pct" label="Percentage (%)">
                        <Input
                          id="rl-pct"
                          type="number"
                          step="0.01"
                          min="0"
                          value={ruleForm.percentagePercent}
                          onChange={(e) =>
                            setRuleForm((r) => ({ ...r, percentagePercent: e.target.value }))
                          }
                        />
                      </FormField>
                    )}

                    <FormField id="rl-floor" label="Min Floor (NGN)">
                      <Input
                        id="rl-floor"
                        value={ruleForm.minSellingNaira}
                        onChange={(e) =>
                          setRuleForm((r) => ({ ...r, minSellingNaira: e.target.value }))
                        }
                      />
                    </FormField>
                    <FormField id="rl-prio" label="Priority (1 = highest)">
                      <Input
                        id="rl-prio"
                        type="number"
                        min={1}
                        value={ruleForm.priority}
                        onChange={(e) => setRuleForm((r) => ({ ...r, priority: e.target.value }))}
                      />
                    </FormField>
                  </div>

                  <FormField id="rl-reason" label="Audit Reason" required>
                    <Input
                      id="rl-reason"
                      value={ruleForm.reason}
                      onChange={(e) => setRuleForm((r) => ({ ...r, reason: e.target.value }))}
                      placeholder="Explain margin adjustment rationale"
                      required
                    />
                  </FormField>

                  <Button type="submit" disabled={submitting}>
                    Save Pricing Rule
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Active &amp; Historical Markup Rules ({rules.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {rules.length === 0 ? (
                  <p className="text-xs text-slate-600">No dynamic markup rules saved yet.</p>
                ) : (
                  <div className="space-y-2">
                    {rules.map((r) => (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-mono font-semibold text-[#101D3A]">
                            {r.code} · v{r.version}
                          </div>
                          <div className="text-slate-600">
                            {r.scope} · {r.targetRole}
                            {r.resellerTier ? ` (${r.resellerTier})` : ''} ·{' '}
                            {r.markupType === 'FIXED_KOBO'
                              ? `+${formatNairaFromKobo(r.fixedMarkupKobo)}`
                              : `+${(r.percentageMarkupBps / 100).toFixed(2)}%`}
                          </div>
                        </div>
                        <StatusIndicator
                          tone={r.isActive ? 'success' : 'neutral'}
                          label={r.isActive ? 'Active' : 'Inactive'}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {activeTab === 'history' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#287BFF]" />
              <span>Immutable Pricing Audit History</span>
            </CardTitle>
            <CardDescription>
              Every bundle price change, promotion update, minimum floor adjustment, and rule edit
              is recorded with previous/new kobo amounts, administrator identity, and reason.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                No pricing changes recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-3">Timestamp (WAT)</th>
                      <th className="px-3 py-3">Bundle / Rule</th>
                      <th className="px-3 py-3">Type</th>
                      <th className="px-3 py-3 text-right">Previous</th>
                      <th className="px-3 py-3 text-right">New</th>
                      <th className="px-3 py-3">Admin</th>
                      <th className="px-3 py-3">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="px-3 py-3 text-slate-600">
                          {formatDateWAT(h.createdAt)}
                        </td>
                        <td className="px-3 py-3 font-mono text-[#101D3A]">
                          {h.bundleSku ?? 'RULE'}
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-700">{h.priceType}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-600">
                          {h.previousPriceKobo !== null
                            ? formatNairaFromKobo(h.previousPriceKobo)
                            : '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-[#101D3A]">
                          {h.newPriceKobo !== null ? formatNairaFromKobo(h.newPriceKobo) : '—'}
                        </td>
                        <td className="px-3 py-3 text-slate-600">{h.adminEmail}</td>
                        <td className="px-3 py-3 text-slate-700">{h.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
