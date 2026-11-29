import { requireAdmin } from '@/lib/security/auth-guards';
import { isDatabaseConfigured } from '@/services/database/client';
import {
  getAdminPricingAndHistory,
  listAdminBundles,
  listAdminNetworksWithStats,
  listAllCategories,
} from '@/services/catalogue/catalogue-service';
import { AdminBundlesClient } from '@/components/admin/admin-bundles-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Data Bundles & Pricing — Admin',
};

export default async function AdminBundlesPage() {
  await requireAdmin();
  const dbReady = isDatabaseConfigured();

  const [networks, categories, bundleData, pricingData] = dbReady
    ? await Promise.all([
        listAdminNetworksWithStats(),
        listAllCategories(),
        listAdminBundles({
          page: 1,
          pageSize: 20,
          network: 'ALL',
          category: 'ALL',
          status: 'ALL',
          q: '',
        }),
        getAdminPricingAndHistory({ limit: 40 }),
      ])
    : [
        [],
        [],
        {
          bundles: [],
          pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
        },
        { rules: [], history: [] },
      ];

  return (
    <AdminBundlesClient
      databaseConfigured={dbReady}
      initialBundles={bundleData.bundles}
      initialPagination={bundleData.pagination}
      networks={networks.map((n) => ({
        id: n.id,
        code: n.code,
        displayName: n.displayName,
      }))}
      initialCategories={categories.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
      }))}
      initialRules={pricingData.rules}
      initialHistory={pricingData.history}
    />
  );
}
