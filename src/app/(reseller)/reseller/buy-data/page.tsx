import { PHASE_06_SANDBOX_NOTICE, appConfig } from '@/config/app';
import { requireReseller } from '@/lib/security/auth-guards';
import { isDatabaseConfigured } from '@/services/database/client';
import { getApprovedResellerCatalogue } from '@/services/catalogue/catalogue-service';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { ResellerCatalogueClient } from '@/components/catalogue/reseller-catalogue-client';
import { NetworkCode } from '@/types/domain';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Buy Data — Reseller',
};

function resolveNetworkParam(raw?: string): 'ALL' | NetworkCode {
  const upper = (raw ?? '').trim().toUpperCase();
  if (upper === NetworkCode.MTN) return NetworkCode.MTN;
  if (upper === NetworkCode.AIRTEL) return NetworkCode.AIRTEL;
  if (upper === NetworkCode.GLO) return NetworkCode.GLO;
  if (upper === NetworkCode.NINE_MOBILE || upper === 'NINE_MOBILE') return NetworkCode.NINE_MOBILE;
  return 'ALL';
}

export default async function ResellerBuyDataPage({
  searchParams,
}: {
  searchParams?: Promise<{ network?: string }>;
}) {
  const ctx = await requireReseller({ requireApproved: true });
  const dbReady = isDatabaseConfigured();
  const resolvedParams = searchParams ? await searchParams : {};
  const initialNetwork = resolveNetworkParam(resolvedParams.network);

  const [catalogue, walletSummary] = dbReady
    ? await Promise.all([
        getApprovedResellerCatalogue(ctx, {
          page: 1,
          pageSize: 50,
          network: initialNetwork,
          category: 'ALL',
          featured: 'ALL',
          q: '',
        }),
        getCustomerWalletSummary(ctx.userId, { limit: 1 }),
      ])
    : [{ networks: [], categories: [], bundles: [] }, null];

  return (
    <ResellerCatalogueClient
      databaseConfigured={dbReady}
      initialWalletBalanceKobo={walletSummary?.wallet.availableBalanceKobo ?? 0}
      fulfilmentMode={appConfig.fulfilmentMode}
      resellerTier={ctx.resellerTier ?? 'STANDARD'}
      initialSelectedNetwork={initialNetwork}
      initialNetworks={catalogue.networks}
      initialCategories={catalogue.categories}
      initialBundles={catalogue.bundles}
      previewNotice={PHASE_06_SANDBOX_NOTICE}
    />
  );
}
