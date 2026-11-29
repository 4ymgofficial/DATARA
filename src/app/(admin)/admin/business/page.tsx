import { requireAdmin } from '@/lib/security/auth-guards';
import { BusinessAccountsClient } from '@/components/admin/business-accounts-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Business accounts — Admin' };
export default async function AdminBusinessPage() {
  await requireAdmin();
  return <div className="flex flex-col gap-5"><div><h1 className="text-2xl font-semibold tracking-tight">Business accounts</h1><p className="mt-1 text-sm text-muted-foreground">Review organization profiles and configure audited purchase caps.</p></div><BusinessAccountsClient /></div>;
}
