/**
 * Public Catalogue Cache & Invalidation Helper (Phase 04)
 *
 * Caching Policy:
 * - Only PUBLIC / unauthenticated retail catalogue snapshots are cached.
 * - Authenticated reseller pricing (tier-specific) is NEVER cached across users.
 * - Any admin network, category, bundle, or pricing mutation immediately increments
 *   the cache epoch and revalidates Next.js cache tags.
 */

import { revalidateTag } from 'next/cache';

export const PUBLIC_CATALOGUE_CACHE_TAG = 'public-catalogue';

interface CacheEntry<T> {
  readonly value: T;
  readonly expiresAtMs: number;
  readonly version: number;
}

const PUBLIC_CACHE_TTL_MS = 60_000;

interface GlobalCatalogueCacheState {
  __catalogueCacheVersion?: number;
  __catalogueCacheStore?: Map<string, CacheEntry<unknown>>;
}

const globalCache = globalThis as unknown as GlobalCatalogueCacheState;

function getStore(): Map<string, CacheEntry<unknown>> {
  if (!globalCache.__catalogueCacheStore) {
    globalCache.__catalogueCacheStore = new Map();
  }
  return globalCache.__catalogueCacheStore;
}

export function getCatalogueCacheVersion(): number {
  if (globalCache.__catalogueCacheVersion === undefined) {
    globalCache.__catalogueCacheVersion = 1;
  }
  return globalCache.__catalogueCacheVersion;
}

export async function getOrSetPublicCatalogueCache<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs = PUBLIC_CACHE_TTL_MS,
): Promise<T> {
  const store = getStore();
  const currentVersion = getCatalogueCacheVersion();
  const existing = store.get(key) as CacheEntry<T> | undefined;
  const now = Date.now();

  if (existing && existing.version === currentVersion && existing.expiresAtMs > now) {
    return existing.value;
  }

  const freshValue = await loader();
  store.set(key, {
    value: freshValue,
    expiresAtMs: now + ttlMs,
    version: currentVersion,
  });
  return freshValue;
}

export function invalidateCatalogueCache(): number {
  const nextVersion = getCatalogueCacheVersion() + 1;
  globalCache.__catalogueCacheVersion = nextVersion;
  getStore().clear();

  try {
    revalidateTag(PUBLIC_CATALOGUE_CACHE_TAG);
  } catch {
    // Safe no-op when invoked outside a Next.js request/build context (e.g. unit tests)
  }

  return nextVersion;
}
