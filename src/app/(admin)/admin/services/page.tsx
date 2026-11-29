import { requireAdmin } from '@/lib/security/auth-guards';
import { AdminServicesClient } from '@/components/admin/admin-services-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Digital Services Ecosystem — Admin',
};

export default async function AdminServicesPage() {
  await requireAdmin();
  return <AdminServicesClient />;
}
