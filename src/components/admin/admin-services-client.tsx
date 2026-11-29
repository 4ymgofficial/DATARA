'use client';

import { useState, useEffect } from 'react';
import {
  Layers,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Power,
  RefreshCw,
  Search,
  Filter,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatNairaFromKobo } from '@/lib/utils/currency';
import { SERVICE_FULFILMENT_AVAILABLE } from '@/services/fulfilment/service-capabilities';

interface Provider {
  id: string;
  code: string;
  name: string;
  category: string;
  isActive: boolean;
  isInMaintenance: boolean;
  sortOrder: number;
}

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  providerCode: string;
  productType: string;
  fixedPriceKobo: number;
  minAmountKobo: number;
  maxAmountKobo: number;
  customerDiscountPercentBps: number;
  resellerDiscountPercentBps: number;
  feeKobo: number;
  isActive: boolean;
  isFeatured: boolean;
}

export function AdminServicesClient() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'PROVIDERS' | 'PRODUCTS'>('PROVIDERS');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadServices = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/services');
      if (res.ok) {
        const json = await res.json();
        if (json.ok && json.data) {
          setProviders(json.data.providers ?? []);
          setProducts(json.data.products ?? []);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadServices();
  }, []);

  const handleToggleProvider = async (provider: Provider, field: 'isActive' | 'isInMaintenance') => {
    try {
      setUpdatingId(provider.id);
      const res = await fetch('/api/admin/services', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'PROVIDER',
          providerId: provider.id,
          [field]: !provider[field],
        }),
      });
      if (res.ok) {
        setProviders((prev) =>
          prev.map((p) => (p.id === provider.id ? { ...p, [field]: !p[field] } : p)),
        );
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleToggleProduct = async (product: Product) => {
    try {
      setUpdatingId(product.id);
      const res = await fetch('/api/admin/services', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'PRODUCT',
          productId: product.id,
          isActive: !product.isActive,
        }),
      });
      if (res.ok) {
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, isActive: !p.isActive } : p)),
        );
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredProviders = providers.filter((p) => {
    if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase()) && !p.code.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const filteredProducts = products.filter((p) => {
    if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase()) && !p.sku.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] p-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101D3A] dark:text-white">
            Digital Services Ecosystem Management
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Configure multi-service utility providers, product SKUs, and discount margins.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadServices} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {!SERVICE_FULFILMENT_AVAILABLE && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Provider records and starter prices are configuration placeholders, not live supplier data. Customer catalogues hide them, and activation is blocked until a verified service-capable integration is implemented.
          </p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('PROVIDERS')}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'PROVIDERS'
              ? 'border-[#287BFF] text-[#287BFF]'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <span>Service Providers ({providers.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('PRODUCTS')}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'PRODUCTS'
              ? 'border-[#287BFF] text-[#287BFF]'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <span>Product Catalogue ({products.length})</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {['ALL', 'AIRTIME', 'ELECTRICITY', 'TV', 'INTERNET', 'GIFT_CARDS', 'GAMING'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#287BFF] text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search provider, SKU or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 text-xs"
          />
        </div>
      </div>

      {/* Content */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : activeTab === 'PROVIDERS' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 uppercase tracking-wider text-[11px] border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Provider Name</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProviders.map((prov) => (
                    <tr key={prov.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                        {prov.category}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                        {prov.code}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {prov.name}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              SERVICE_FULFILMENT_AVAILABLE && prov.isActive
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                            }`}
                          >
                            {!SERVICE_FULFILMENT_AVAILABLE ? 'Unavailable' : prov.isActive ? 'Active' : 'Disabled'}
                          </span>
                          {prov.isInMaintenance && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              Maintenance
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={updatingId === prov.id}
                            onClick={() => handleToggleProvider(prov, 'isInMaintenance')}
                            className="text-[11px]"
                          >
                            {prov.isInMaintenance ? 'Clear Maint.' : 'Set Maint.'}
                          </Button>
                          <Button
                            variant={prov.isActive ? 'outline' : 'primary'}
                            size="sm"
                            disabled={updatingId === prov.id || (!SERVICE_FULFILMENT_AVAILABLE && !prov.isActive)}
                            onClick={() => handleToggleProvider(prov, 'isActive')}
                            className="text-[11px]"
                          >
                            {prov.isActive ? 'Disable' : 'Enable'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 uppercase tracking-wider text-[11px] border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Product Name</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Price / Range</th>
                    <th className="px-4 py-3">Cust / Reseller Disc</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Toggle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                        {p.category}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-900 dark:text-white">
                        {p.sku}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {p.name}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{p.productType}</td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                        {!SERVICE_FULFILMENT_AVAILABLE
                          ? 'Provider pricing unavailable'
                          : p.fixedPriceKobo > 0
                            ? formatNairaFromKobo(p.fixedPriceKobo)
                            : `${formatNairaFromKobo(p.minAmountKobo)} – ${formatNairaFromKobo(p.maxAmountKobo)}`}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">
                        {(p.customerDiscountPercentBps / 100).toFixed(1)}% / {(p.resellerDiscountPercentBps / 100).toFixed(1)}%
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            SERVICE_FULFILMENT_AVAILABLE && p.isActive
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                          }`}
                        >
                          {!SERVICE_FULFILMENT_AVAILABLE ? 'Unavailable' : p.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant={p.isActive ? 'outline' : 'primary'}
                          size="sm"
                          disabled={updatingId === p.id || (!SERVICE_FULFILMENT_AVAILABLE && !p.isActive)}
                          onClick={() => handleToggleProduct(p)}
                          className="text-[11px]"
                        >
                          {p.isActive ? 'Disable' : 'Enable'}
                        </Button>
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
