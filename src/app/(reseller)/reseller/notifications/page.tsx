import { requireReseller } from '@/lib/security/auth-guards';
import { NotificationsCentreClient } from '@/components/services/notifications-centre-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Notification Centre — Reseller',
};

export default async function ResellerNotificationsPage() {
  await requireReseller();
  return <NotificationsCentreClient portalRole="reseller" />;
}
