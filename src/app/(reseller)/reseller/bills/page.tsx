import { requireReseller } from '@/lib/security/auth-guards';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { BillsPurchaseClient } from '@/components/services/bills-purchase-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Wholesale Bills & TV — Reseller',
};

export default async function ResellerBillsPage() {
  const ctx = await requireReseller({ requireApproved: true });
  const walletSummary = await getCustomerWalletSummary(ctx.userId, { limit: 1 });

  return (
    <BillsPurchaseClient
      portalRole="reseller"
      initialWalletBalanceKobo={walletSummary?.wallet.availableBalanceKobo ?? 0}
    />
  );
}
