import { AdminOrdersClient } from '@/components/admin/admin-orders-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Orders Management — Admin',
};

export default function AdminOrdersPage() {
  return <AdminOrdersClient />;
}

