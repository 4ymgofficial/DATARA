import { requireReseller } from '@/lib/security/auth-guards';
import { ResellerStorefrontClient } from '@/components/reseller/reseller-storefront-client';
import { getApprovedResellerCatalogue } from '@/services/catalogue/catalogue-service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Storefront — Reseller' };
export default async function ResellerStorefrontPage() {
  const ctx = await requireReseller({ requireApproved: true });
  const catalogue = await getApprovedResellerCatalogue(ctx, { page: 1, pageSize: 100, network: 'ALL', category: 'ALL', featured: 'ALL', q: '' });
  const products = catalogue.bundles.map((bundle) => ({ id: bundle.id, name: `${bundle.networkCode} · ${bundle.name}` }));
  return <div className="flex flex-col gap-5"><div><h1 className="text-2xl font-semibold tracking-tight">Storefront</h1><p className="mt-1 text-sm text-muted-foreground">Create a shareable DATARA-branded destination for your customers.</p></div><ResellerStorefrontClient products={products} /></div>;
}
