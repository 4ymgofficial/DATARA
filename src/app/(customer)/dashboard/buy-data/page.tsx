import { PHASE_06_SANDBOX_NOTICE, appConfig } from '@/config/app';
import { requireCustomer } from '@/lib/security/auth-guards';
import { isDatabaseConfigured } from '@/services/database/client';
import { getPublicOrCustomerCatalogue } from '@/services/catalogue/catalogue-service';
import { getCustomerWalletSummary } from '@/services/wallet/ledger-service';
import { CustomerCatalogueClient } from '@/components/catalogue/customer-catalogue-client';
import { NetworkCode } from '@/types/domain';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Buy Data — Customer',
};

function resolveNetworkParam(raw?: string): 'ALL' | NetworkCode {
  const upper = (raw ?? '').trim().toUpperCase();
  if (upper === NetworkCode.MTN) return NetworkCode.MTN;
  if (upper === NetworkCode.AIRTEL) return NetworkCode.AIRTEL;
  if (upper === NetworkCode.GLO) return NetworkCode.GLO;
  if (upper === NetworkCode.NINE_MOBILE || upper === 'NINE_MOBILE') return NetworkCode.NINE_MOBILE;
  return 'ALL';
}

export default async function CustomerBuyDataPage({
  searchParams,
}: {
  searchParams?: Promise<{ network?: string }>;
}) {
  const ctx = await requireCustomer();
  const dbReady = isDatabaseConfigured();
  const resolvedParams = searchParams ? await searchParams : {};
  const initialNetwork = resolveNetworkParam(resolvedParams.network);

  const [catalogue, walletSummary] = dbReady
    ? await Promise.all([
        getPublicOrCustomerCatalogue({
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
    <CustomerCatalogueClient
      databaseConfigured={dbReady}
      initialWalletBalanceKobo={walletSummary?.wallet.availableBalanceKobo ?? 0}
      fulfilmentMode={appConfig.fulfilmentMode}
      initialSelectedNetwork={initialNetwork}
      initialNetworks={catalogue.networks}
      initialCategories={catalogue.categories}
      initialBundles={catalogue.bundles}
      previewNotice={PHASE_06_SANDBOX_NOTICE}
    />
  );
}
