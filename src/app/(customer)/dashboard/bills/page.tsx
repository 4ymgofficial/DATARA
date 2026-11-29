import { requireCustomer } from '@/lib/security/auth-guards';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { BillsPurchaseClient } from '@/components/services/bills-purchase-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Bills & Cable TV — Customer',
};

export default async function CustomerBillsPage() {
  const ctx = await requireCustomer();
  const walletSummary = await getCustomerWalletSummary(ctx.userId, { limit: 1 });

  return (
    <BillsPurchaseClient
      portalRole="customer"
      initialWalletBalanceKobo={walletSummary?.wallet.availableBalanceKobo ?? 0}
    />
  );
}
