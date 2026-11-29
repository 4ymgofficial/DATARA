import { requireReseller } from '@/lib/security/auth-guards';
import { isDatabaseConfigured } from '@/services/database/client';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { getPaystackRuntimeConfig } from '@/services/payments/paystack-validator';
import {
  MAX_WALLET_FUNDING_KOBO,
  MIN_WALLET_FUNDING_KOBO,
} from '@/lib/validation/schemas';
import {
  CustomerWalletClient,
  type CustomerWalletInitialData,
} from '@/components/wallet/customer-wallet-client';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Wallet — Reseller',
};

export default async function ResellerWalletPage() {
  const ctx = await requireReseller({ requireApproved: true });
  const databaseConfigured = isDatabaseConfigured();
  const paystack = getPaystackRuntimeConfig();

  let initialData: CustomerWalletInitialData = {
    databaseConfigured,
    paystackConfigured: paystack.isConfigured,
    paystackConfigurationIssue: paystack.configurationIssue,
    minFundingKobo: MIN_WALLET_FUNDING_KOBO,
    maxFundingKobo: MAX_WALLET_FUNDING_KOBO,
    wallet: {
      currency: 'NGN',
      availableBalanceKobo: 0,
      cachedBalanceKobo: 0,
      reconciled: true,
      isFrozen: false,
      ledgerEntriesCount: 0,
    },
    totals: {
      pendingPaymentsKobo: 0,
      completedFundingKobo: 0,
      reversedFundingKobo: 0,
    },
    recentPayments: [],
    recentLedger: [],
  };

  if (databaseConfigured) {
    const summary = await getCustomerWalletSummary(ctx.userId);
    initialData = {
      ...initialData,
      wallet: summary.wallet,
      totals: summary.totals,
      recentPayments: summary.recentPayments.map((p) => ({
        ...p,
        verifiedAt: p.verifiedAt ? p.verifiedAt.toISOString() : null,
        creditedAt: p.creditedAt ? p.creditedAt.toISOString() : null,
        reversedAt: p.reversedAt ? p.reversedAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      })),
      recentLedger: summary.recentLedger.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
    };
  }

  return <CustomerWalletClient initialData={initialData} />;
}
