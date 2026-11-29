import { requireAdmin } from '@/lib/security/auth-guards';
import { ReferralCampaignsClient } from '@/components/admin/referral-campaigns-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Referral campaigns — Admin' };
export default async function AdminReferralsPage() {
  await requireAdmin();
  return <div className="flex flex-col gap-5"><div><h1 className="text-2xl font-semibold tracking-tight">Referral campaigns</h1><p className="mt-1 text-sm text-muted-foreground">Configure eligibility and confirmed benefits with an audit trail.</p></div><ReferralCampaignsClient /></div>;
}
