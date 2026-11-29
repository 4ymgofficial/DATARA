import { requireCustomer } from '@/lib/security/auth-guards';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { AirtimePurchaseClient } from '@/components/services/airtime-purchase-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Airtime Recharge — Customer',
};

export default async function CustomerAirtimePage() {
  const ctx = await requireCustomer();
  const walletSummary = await getCustomerWalletSummary(ctx.userId, { limit: 1 });

  return (
    <AirtimePurchaseClient
      portalRole="customer"
      initialWalletBalanceKobo={walletSummary?.wallet.availableBalanceKobo ?? 0}
    />
  );
}
