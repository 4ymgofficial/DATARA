import { requireAuthenticatedUser } from '@/lib/security/auth-guards';
import { isDatabaseConfigured } from '@/services/database/client';
import { getPublicOrCustomerCatalogue } from '@/services/catalogue/catalogue-service';
import { BusinessWorkspaceClient } from '@/components/business/business-workspace-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Business workspace' };
export default async function BusinessWorkspacePage() {
  await requireAuthenticatedUser();
  const catalogue = isDatabaseConfigured() ? await getPublicOrCustomerCatalogue({ page: 1, pageSize: 100, network: 'ALL', category: 'ALL', featured: 'ALL', q: '' }) : null;
  const bundles = (catalogue?.bundles ?? []).map((bundle) => ({ id: bundle.id, name: bundle.name, networkCode: bundle.networkCode, finalPriceKobo: bundle.quote.finalPriceKobo }));
  return <div className="flex flex-col gap-5"><div><h1 className="text-2xl font-semibold tracking-tight">Business workspace</h1><p className="mt-1 text-sm text-muted-foreground">Organization-level beneficiaries, spending controls and traceable bulk service orders.</p></div><BusinessWorkspaceClient bundles={bundles} /></div>;
}
