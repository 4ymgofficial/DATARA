import { requireAdmin } from '@/lib/security/auth-guards';
import { NotificationsCentreClient } from '@/components/services/notifications-centre-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Notification Centre — Admin',
};

export default async function AdminNotificationsPage() {
  await requireAdmin();
  return <NotificationsCentreClient portalRole="admin" />;
}
