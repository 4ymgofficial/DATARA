import { requireCustomer } from '@/lib/security/auth-guards';
import { NotificationsCentreClient } from '@/components/services/notifications-centre-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Notification Centre — Customer',
};

export default async function CustomerNotificationsPage() {
  await requireCustomer();
  return <NotificationsCentreClient portalRole="customer" />;
}
