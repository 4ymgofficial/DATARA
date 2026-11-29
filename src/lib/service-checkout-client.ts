'use client';

import { useCallback, useRef } from 'react';
import useSWR from 'swr';
import type { ServiceProductDTO, ServiceProviderDTO } from '@/services/catalogue/services-catalogue';
import type { ServiceCategory } from '@/types/domain';

type ApiEnvelope<T> = {
  ok: boolean;
  data?: T;
  error?: { message?: string };
};

type ServiceCatalogueResponse = {
  providers: ServiceProviderDTO[];
  products: ServiceProductDTO[];
  fulfilmentAvailable?: boolean;
};

type CustomerMeResponse = {
  wallet?: { balanceKobo?: number };
};

async function fetchJson<T>(url: string): Promise<ApiEnvelope<T>> {
  const response = await fetch(url, { headers: { accept: 'application/json' } });
  const payload = (await response.json()) as ApiEnvelope<T>;

  if (!response.ok || !payload.ok) {
    throw new Error(payload.error?.message ?? 'Unable to load service data.');
  }

  return payload;
}

export function useServiceCheckoutData(
  category: ServiceCategory | undefined,
  initialWalletBalanceKobo: number,
) {
  const catalogueKey = category
    ? `/api/services/catalogue?category=${encodeURIComponent(category)}`
    : '/api/services/catalogue';
  const catalogueQuery = useSWR<ApiEnvelope<ServiceCatalogueResponse>>(catalogueKey, fetchJson);
  const accountQuery = useSWR<ApiEnvelope<CustomerMeResponse>>('/api/customer/me', fetchJson, {
    fallbackData: {
      ok: true,
      data: { wallet: { balanceKobo: initialWalletBalanceKobo } },
    },
  });

  const { mutate: mutateAccount } = accountQuery;
  const setWalletBalanceKobo = useCallback(
    (balanceKobo: number) => {
      void mutateAccount(
        (current) => ({
          ok: current?.ok ?? true,
          data: {
            ...current?.data,
            wallet: { ...current?.data?.wallet, balanceKobo },
          },
        }),
        { revalidate: false },
      );
    },
    [mutateAccount],
  );

  const error = catalogueQuery.error ?? accountQuery.error;

  return {
    products: catalogueQuery.data?.data?.products ?? [],
    providers: catalogueQuery.data?.data?.providers ?? [],
    walletBalanceKobo: accountQuery.data?.data?.wallet?.balanceKobo ?? initialWalletBalanceKobo,
    setWalletBalanceKobo,
    isLoading: catalogueQuery.isLoading || accountQuery.isLoading,
    errorMessage: error instanceof Error ? error.message : error ? 'Unable to load service data.' : null,
  };
}

export function useRequestIdempotencyKey(prefix: string, intent: string) {
  const keyRef = useRef<{ intent: string; key: string } | null>(null);

  const getKey = useCallback(() => {
    if (!keyRef.current || keyRef.current.intent !== intent) {
      keyRef.current = {
        intent,
        key: `${prefix}-${globalThis.crypto.randomUUID()}`,
      };
    }

    return keyRef.current.key;
  }, [intent, prefix]);

  const resetKey = useCallback(() => {
    keyRef.current = null;
  }, []);

  return { getKey, resetKey };
}
