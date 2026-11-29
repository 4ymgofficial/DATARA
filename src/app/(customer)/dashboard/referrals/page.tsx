import { requireAuthenticatedUser } from '@/lib/security/auth-guards';
import { ReferralDashboardClient } from '@/components/customer/referral-dashboard-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Referrals' };
export default async function ReferralsPage() {
  await requireAuthenticatedUser();
  return <div className="flex flex-col gap-5"><div><h1 className="text-2xl font-semibold tracking-tight">Referrals &amp; rewards</h1><p className="mt-1 text-sm text-muted-foreground">Track registrations, qualifying purchases and confirmed ledger-backed rewards.</p></div><ReferralDashboardClient /></div>;
}
