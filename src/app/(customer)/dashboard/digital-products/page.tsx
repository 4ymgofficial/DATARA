import { requireCustomer } from '@/lib/security/auth-guards';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { DigitalProductsClient } from '@/components/services/digital-products-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Gift Cards & Gaming — Customer',
};

export default async function CustomerDigitalProductsPage() {
  const ctx = await requireCustomer();
  const walletSummary = await getCustomerWalletSummary(ctx.userId, { limit: 1 });

  return (
    <DigitalProductsClient
      portalRole="customer"
      initialWalletBalanceKobo={walletSummary?.wallet.availableBalanceKobo ?? 0}
    />
  );
}
