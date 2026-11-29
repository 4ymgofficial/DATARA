import { requireReseller } from '@/lib/security/auth-guards';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { DigitalProductsClient } from '@/components/services/digital-products-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Digital Vouchers — Reseller',
};

export default async function ResellerDigitalProductsPage() {
  const ctx = await requireReseller({ requireApproved: true });
  const walletSummary = await getCustomerWalletSummary(ctx.userId, { limit: 1 });

  return (
    <DigitalProductsClient
      portalRole="reseller"
      initialWalletBalanceKobo={walletSummary?.wallet.availableBalanceKobo ?? 0}
    />
  );
}
