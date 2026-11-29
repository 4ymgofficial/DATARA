import { requireAdmin } from '@/lib/security/auth-guards';
import { isDatabaseConfigured } from '@/services/database/client';
import { listAdminNetworksWithStats } from '@/services/catalogue/catalogue-service';
import { AdminNetworksClient } from '@/components/admin/admin-networks-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Networks — Admin',
};

export default async function AdminNetworksPage() {
  await requireAdmin();
  const dbReady = isDatabaseConfigured();
  const networks = dbReady ? await listAdminNetworksWithStats() : [];

  return <AdminNetworksClient databaseConfigured={dbReady} initialNetworks={networks} />;
}
