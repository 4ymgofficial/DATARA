import { requireReseller } from '@/lib/security/auth-guards';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { AirtimePurchaseClient } from '@/components/services/airtime-purchase-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Wholesale Airtime — Reseller',
};

export default async function ResellerAirtimePage() {
  const ctx = await requireReseller({ requireApproved: true });
  const walletSummary = await getCustomerWalletSummary(ctx.userId, { limit: 1 });

  return (
    <AirtimePurchaseClient
      portalRole="reseller"
      initialWalletBalanceKobo={walletSummary?.wallet.availableBalanceKobo ?? 0}
    />
  );
}
