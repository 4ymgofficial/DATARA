/**
 * Catalogue, Network, Dynamic Pricing & Supplier Mapping Service (Phase 04)
 *
 * Server-only database operations for Nigerian telecom networks, configurable
 * bundle categories, data bundles, dynamic pricing schedules/rules, immutable
 * pricing history, and confidential admin supplier product mappings.
 */

import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { DEFAULT_BUNDLE_CATEGORIES, SUPPORTED_NETWORKS } from '@/config/app';
import { getDb } from '@/services/database/client';
import {
  bundleCategories,
  bundlePrices,
  bundlePricingConfigs,
  dataBundles,
  networks,
  orders,
  priceBooks,
  pricingHistory,
  pricingRules,
  supplierProductMappings,
  suppliers,
  users,
} from '@/services/database/schema';
import { recordAuditEvent } from '@/lib/security/audit';
import type { AuthenticatedContext } from '@/lib/security/auth-guards';
import { ApplicationError } from '@/lib/security/errors';
import { getOrSetPublicCatalogueCache, invalidateCatalogueCache } from './catalogue-cache';
import { getSupplierAdapter } from '@/services/fulfilment/registry';
import {
  calculateBundlePriceQuote,
  type PricingEngineConfigInput,
  type PricingEngineRuleInput,
} from './pricing-engine';
import {
  AccountRole,
  AccountStatus,
  type AuthoritativePriceQuote,
  type NetworkCode,
  type ResellerTierCode,
} from '@/types/domain';

export interface PublicNetworkDTO {
  readonly id: string;
  readonly code: NetworkCode;
  readonly name: string;
  readonly slug: string;
  readonly displayName: string;
  readonly logoRef: string | null;
  readonly brandColorHex: string;
  readonly isActive: boolean;
  readonly isInMaintenance: boolean;
  readonly maintenanceMessage: string | null;
  readonly sortOrder: number;
  readonly bundleCount: number;
}

export interface CatalogueBundleItemDTO {
  readonly id: string;
  readonly networkId: string;
  readonly networkCode: NetworkCode;
  readonly networkName: string;
  readonly networkIsActive: boolean;
  readonly networkInMaintenance: boolean;
  readonly networkMaintenanceMessage: string | null;
  readonly sku: string;
  readonly name: string;
  readonly category: string;
  readonly allowanceMb: number;
  readonly validityDays: number;
  readonly validityLabel: string;
  readonly description: string | null;
  readonly isActive: boolean;
  readonly isFeatured: boolean;
  readonly displayOrder: number;
  readonly quote: AuthoritativePriceQuote;
}

export interface CatalogueFilterParams {
  readonly page: number;
  readonly pageSize: number;
  readonly network: 'ALL' | NetworkCode;
  readonly category: string;
  readonly featured: 'ALL' | 'TRUE' | 'FALSE';
  readonly q: string;
}

/**
 * Ensures the 4 Nigerian MNOs, system bundle categories, and default retail/reseller
 * price books exist idempotently when PostgreSQL is connected.
 */
export async function ensureCoreCatalogueRecords(): Promise<void> {
  const db = getDb();

  for (const net of SUPPORTED_NETWORKS) {
    await db
      .insert(networks)
      .values({
        code: net.code,
        name: net.displayName,
        slug: net.slug,
        displayName: net.displayName,
        logoRef: net.logoRef,
        brandColorHex: net.accentHex,
        isActive: true,
        isInMaintenance: false,
        sortOrder: net.sortOrder,
      })
      .onConflictDoNothing({ target: networks.code });
  }

  for (const cat of DEFAULT_BUNDLE_CATEGORIES) {
    await db
      .insert(bundleCategories)
      .values({
        code: cat.code,
        name: cat.name,
        description: cat.description,
        isSystem: true,
        isActive: true,
        sortOrder: cat.sortOrder,
      })
      .onConflictDoNothing({ target: bundleCategories.code });
  }

  await db
    .insert(priceBooks)
    .values([
      {
        code: 'PB-RETAIL-NGN',
        name: 'Default Customer Retail Price Book',
        targetRole: AccountRole.CUSTOMER,
        isDefault: true,
      },
      {
        code: 'PB-RESELLER-NGN',
        name: 'Default Reseller Wholesale Price Book',
        targetRole: AccountRole.RESELLER,
        isDefault: true,
      },
    ])
    .onConflictDoNothing({ target: priceBooks.code });
}

function pickEffectiveConfig(
  configs: readonly (typeof bundlePricingConfigs.$inferSelect)[],
  now: Date,
): PricingEngineConfigInput | null {
  const active = configs
    .filter((cfg) => {
      if (!cfg.isActive) return false;
      if (cfg.effectiveFrom.getTime() > now.getTime()) return false;
      if (cfg.effectiveTo && cfg.effectiveTo.getTime() <= now.getTime()) return false;
      return true;
    })
    .sort((a, b) => {
      const fromDiff = b.effectiveFrom.getTime() - a.effectiveFrom.getTime();
      if (fromDiff !== 0) return fromDiff;
      return b.version - a.version;
    });

  const best = active[0];
  if (!best) return null;

  return {
    id: best.id,
    dataBundleId: best.dataBundleId,
    customerPriceKobo: best.customerPriceKobo,
    resellerPriceKobo: best.resellerPriceKobo,
    promoCustomerPriceKobo: best.promoCustomerPriceKobo,
    promoResellerPriceKobo: best.promoResellerPriceKobo,
    promoStartsAt: best.promoStartsAt,
    promoEndsAt: best.promoEndsAt,
    isPromoActive: best.isPromoActive,
    minResellerTier: (best.minResellerTier as ResellerTierCode | null) ?? null,
    minSellingPriceKobo: best.minSellingPriceKobo,
    effectiveFrom: best.effectiveFrom,
    effectiveTo: best.effectiveTo,
    isActive: best.isActive,
    version: best.version,
  };
}

function mapRulesToEngine(
  rows: readonly (typeof pricingRules.$inferSelect)[],
): PricingEngineRuleInput[] {
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    scope: r.scope,
    networkId: r.networkId,
    dataBundleId: r.dataBundleId,
    targetRole: r.targetRole === AccountRole.RESELLER ? 'RESELLER' : 'CUSTOMER',
    resellerTier: (r.resellerTier as ResellerTierCode | null) ?? null,
    markupType: r.markupType,
    fixedMarkupKobo: r.fixedMarkupKobo,
    percentageMarkupBps: r.percentageMarkupBps,
    minSellingPriceKobo: r.minSellingPriceKobo,
    priority: r.priority,
    isActive: r.isActive,
    version: r.version,
    effectiveFrom: r.effectiveFrom,
    effectiveTo: r.effectiveTo,
  }));
}

async function queryNetworksSummaryInternal(): Promise<PublicNetworkDTO[]> {
  await ensureCoreCatalogueRecords();
  const db = getDb();

  const networkRows = await db
    .select()
    .from(networks)
    .orderBy(asc(networks.sortOrder), asc(networks.name));

  const counts = await db
    .select({
      networkId: dataBundles.networkId,
      total: sql<string>`COUNT(*)`,
    })
    .from(dataBundles)
    .where(and(eq(dataBundles.isArchived, false), eq(dataBundles.isActive, true)))
    .groupBy(dataBundles.networkId);

  const countMap = new Map(counts.map((row) => [row.networkId, Number(row.total ?? 0)]));

  return networkRows.map((n) => ({
    id: n.id,
    code: n.code as NetworkCode,
    name: n.name,
    slug: n.slug || n.code.toLowerCase(),
    displayName: n.displayName || n.name,
    logoRef: n.logoRef,
    brandColorHex: n.brandColorHex,
    isActive: n.isActive,
    isInMaintenance: n.isInMaintenance,
    maintenanceMessage: n.maintenanceMessage,
    sortOrder: n.sortOrder,
    bundleCount: countMap.get(n.id) ?? 0,
  }));
}

export async function listPublicNetworks(): Promise<PublicNetworkDTO[]> {
  return getOrSetPublicCatalogueCache('networks:public', queryNetworksSummaryInternal);
}

async function queryCatalogueForCaller(
  params: CatalogueFilterParams,
  caller: {
    role: AccountRole | 'PUBLIC';
    accountStatus?: AccountStatus;
    resellerApprovalStatus?: 'PENDING' | 'APPROVED' | 'SUSPENDED' | null;
    resellerTier?: ResellerTierCode | null;
  },
) {
  await ensureCoreCatalogueRecords();
  const db = getDb();
  const now = new Date();

  const allNetworks = await queryNetworksSummaryInternal();
  const categories = await db
    .select()
    .from(bundleCategories)
    .where(eq(bundleCategories.isActive, true))
    .orderBy(asc(bundleCategories.sortOrder), asc(bundleCategories.name));

  const filters: SQL[] = [eq(dataBundles.isArchived, false)];
  if (params.network !== 'ALL') {
    const net = allNetworks.find((n) => n.code === params.network);
    if (net) {
      filters.push(eq(dataBundles.networkId, net.id));
    }
  }
  if (params.category && params.category !== 'ALL') {
    filters.push(eq(dataBundles.category, params.category));
  }
  if (params.featured === 'TRUE') {
    filters.push(eq(dataBundles.isFeatured, true));
  } else if (params.featured === 'FALSE') {
    filters.push(eq(dataBundles.isFeatured, false));
  }
  if (params.q.length > 0) {
    const pattern = `%${params.q}%`;
    const searchCond = or(
      ilike(dataBundles.name, pattern),
      ilike(dataBundles.sku, pattern),
      ilike(dataBundles.description, pattern),
    );
    if (searchCond) filters.push(searchCond);
  }

  const whereClause = and(...filters);
  const offset = (params.page - 1) * params.pageSize;

  const [countRow] = await db
    .select({ total: sql<string>`COUNT(*)` })
    .from(dataBundles)
    .where(whereClause);

  const bundleRows = await db
    .select()
    .from(dataBundles)
    .where(whereClause)
    .orderBy(
      desc(dataBundles.isFeatured),
      asc(dataBundles.displayOrder),
      asc(dataBundles.allowanceMb),
    )
    .limit(params.pageSize)
    .offset(offset);

  const bundleIds = bundleRows.map((b) => b.id);
  const pricingConfigRows =
    bundleIds.length > 0
      ? await db
          .select()
          .from(bundlePricingConfigs)
          .where(inArray(bundlePricingConfigs.dataBundleId, bundleIds))
      : [];

  const activeRules = await db
    .select()
    .from(pricingRules)
    .where(eq(pricingRules.isActive, true));
  const engineRules = mapRulesToEngine(activeRules);
  const networkMap = new Map(allNetworks.map((n) => [n.id, n]));

  const items: CatalogueBundleItemDTO[] = bundleRows.map((bundle) => {
    const net = networkMap.get(bundle.networkId)!;
    const bundleConfigs = pricingConfigRows.filter((c) => c.dataBundleId === bundle.id);
    const activeConfig = pickEffectiveConfig(bundleConfigs, now);

    const quote = calculateBundlePriceQuote({
      network: {
        id: net.id,
        code: net.code,
        displayName: net.displayName,
        isActive: net.isActive,
        isInMaintenance: net.isInMaintenance,
        maintenanceMessage: net.maintenanceMessage,
      },
      bundle: {
        id: bundle.id,
        networkId: bundle.networkId,
        sku: bundle.sku,
        name: bundle.name,
        category: bundle.category,
        allowanceMb: bundle.allowanceMb,
        validityDays: bundle.validityDays,
        validityLabel: bundle.validityLabel,
        isActive: bundle.isActive,
        isArchived: bundle.isArchived,
      },
      pricingConfig: activeConfig,
      pricingRules: engineRules,
      caller,
      now,
    });

    return {
      id: bundle.id,
      networkId: bundle.networkId,
      networkCode: net.code,
      networkName: net.displayName,
      networkIsActive: net.isActive,
      networkInMaintenance: net.isInMaintenance,
      networkMaintenanceMessage: net.maintenanceMessage,
      sku: bundle.sku,
      name: bundle.name,
      category: bundle.category,
      allowanceMb: bundle.allowanceMb,
      validityDays: bundle.validityDays,
      validityLabel: bundle.validityLabel,
      description: bundle.description,
      isActive: bundle.isActive,
      isFeatured: bundle.isFeatured,
      displayOrder: bundle.displayOrder,
      quote,
    };
  });

  const totalItems = Number(countRow?.total ?? 0);

  return {
    networks: allNetworks,
    categories: categories.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      description: c.description,
      isSystem: c.isSystem,
      sortOrder: c.sortOrder,
    })),
    bundles: items,
    pagination: {
      page: params.page,
      pageSize: params.pageSize,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / params.pageSize)),
    },
  };
}

/**
 * Public / Customer retail catalogue read — uses public-only cache.
 */
export async function getPublicOrCustomerCatalogue(params: CatalogueFilterParams) {
  const cacheKey = `catalogue:retail:${params.network}:${params.category}:${params.featured}:${params.q}:${params.page}:${params.pageSize}`;
  return getOrSetPublicCatalogueCache(cacheKey, () =>
    queryCatalogueForCaller(params, { role: AccountRole.CUSTOMER }),
  );
}

/**
 * Approved Reseller wholesale catalogue read — NEVER cached across users.
 */
export async function getApprovedResellerCatalogue(
  ctx: AuthenticatedContext,
  params: CatalogueFilterParams,
) {
  if (
    ctx.role !== AccountRole.RESELLER ||
    ctx.status !== AccountStatus.ACTIVE ||
    ctx.resellerApprovalStatus !== 'APPROVED'
  ) {
    throw new ApplicationError(
      'FORBIDDEN',
      'Only active, administrator-approved resellers may access wholesale pricing.',
      403,
    );
  }

  return queryCatalogueForCaller(params, {
    role: AccountRole.RESELLER,
    accountStatus: ctx.status,
    resellerApprovalStatus: ctx.resellerApprovalStatus,
    resellerTier: ctx.resellerTier ?? 'STANDARD',
  });
}

/**
 * Computes a server-authoritative price quote for a single bundle and verified caller.
 */
export async function getAuthoritativeBundleQuote(
  bundleId: string,
  caller: {
    role: AccountRole | 'PUBLIC';
    accountStatus?: AccountStatus;
    resellerApprovalStatus?: 'PENDING' | 'APPROVED' | 'SUSPENDED' | null;
    resellerTier?: ResellerTierCode | null;
  },
): Promise<CatalogueBundleItemDTO> {
  const db = getDb();
  const now = new Date();

  const [bundle] = await db
    .select()
    .from(dataBundles)
    .where(eq(dataBundles.id, bundleId))
    .limit(1);

  if (!bundle) {
    throw new ApplicationError('NOT_FOUND', 'Requested data bundle was not found.', 404);
  }

  const [net] = await db
    .select()
    .from(networks)
    .where(eq(networks.id, bundle.networkId))
    .limit(1);

  if (!net) {
    throw new ApplicationError('NOT_FOUND', 'Associated mobile network was not found.', 404);
  }

  const configs = await db
    .select()
    .from(bundlePricingConfigs)
    .where(eq(bundlePricingConfigs.dataBundleId, bundle.id));

  const activeConfig = pickEffectiveConfig(configs, now);
  const activeRules = await db
    .select()
    .from(pricingRules)
    .where(eq(pricingRules.isActive, true));

  const displayName = net.displayName || net.name;
  const quote = calculateBundlePriceQuote({
    network: {
      id: net.id,
      code: net.code as NetworkCode,
      displayName,
      isActive: net.isActive,
      isInMaintenance: net.isInMaintenance,
      maintenanceMessage: net.maintenanceMessage,
    },
    bundle: {
      id: bundle.id,
      networkId: bundle.networkId,
      sku: bundle.sku,
      name: bundle.name,
      category: bundle.category,
      allowanceMb: bundle.allowanceMb,
      validityDays: bundle.validityDays,
      validityLabel: bundle.validityLabel,
      isActive: bundle.isActive,
      isArchived: bundle.isArchived,
    },
    pricingConfig: activeConfig,
    pricingRules: mapRulesToEngine(activeRules),
    caller,
    now,
  });

  return {
    id: bundle.id,
    networkId: bundle.networkId,
    networkCode: net.code as NetworkCode,
    networkName: displayName,
    networkIsActive: net.isActive,
    networkInMaintenance: net.isInMaintenance,
    networkMaintenanceMessage: net.maintenanceMessage,
    sku: bundle.sku,
    name: bundle.name,
    category: bundle.category,
    allowanceMb: bundle.allowanceMb,
    validityDays: bundle.validityDays,
    validityLabel: bundle.validityLabel,
    description: bundle.description,
    isActive: bundle.isActive,
    isFeatured: bundle.isFeatured,
    displayOrder: bundle.displayOrder,
    quote,
  };
}

/**
 * Admin: Network Management & Catalogue Statistics
 */
export async function listAdminNetworksWithStats() {
  await ensureCoreCatalogueRecords();
  const db = getDb();

  const networkRows = await db
    .select()
    .from(networks)
    .orderBy(asc(networks.sortOrder), asc(networks.name));

  const bundleRows = await db
    .select()
    .from(dataBundles)
    .orderBy(asc(dataBundles.displayOrder), asc(dataBundles.allowanceMb));

  return networkRows.map((n) => {
    const associated = bundleRows.filter((b) => b.networkId === n.id && !b.isArchived);
    const activeCount = associated.filter((b) => b.isActive).length;
    const featuredCount = associated.filter((b) => b.isFeatured).length;

    return {
      id: n.id,
      code: n.code as NetworkCode,
      name: n.name,
      slug: n.slug || n.code.toLowerCase(),
      displayName: n.displayName || n.name,
      logoRef: n.logoRef,
      brandColorHex: n.brandColorHex,
      isActive: n.isActive,
      isInMaintenance: n.isInMaintenance,
      maintenanceMessage: n.maintenanceMessage,
      sortOrder: n.sortOrder,
      createdAt: n.createdAt.toISOString(),
      updatedAt: n.updatedAt.toISOString(),
      stats: {
        totalBundles: associated.length,
        activeBundles: activeCount,
        inactiveBundles: associated.length - activeCount,
        featuredBundles: featuredCount,
      },
      associatedBundles: associated.map((b) => ({
        id: b.id,
        sku: b.sku,
        name: b.name,
        category: b.category,
        allowanceMb: b.allowanceMb,
        validityLabel: b.validityLabel,
        isActive: b.isActive,
        isFeatured: b.isFeatured,
      })),
    };
  });
}

export async function updateAdminNetwork(
  adminCtx: AuthenticatedContext,
  networkId: string,
  input: {
    displayName?: string;
    slug?: string;
    logoRef?: string | null;
    brandColorHex?: string;
    isActive?: boolean;
    isInMaintenance?: boolean;
    maintenanceMessage?: string | null;
    sortOrder?: number;
  },
  ipAddress?: string | null,
) {
  const db = getDb();
  const [existing] = await db.select().from(networks).where(eq(networks.id, networkId)).limit(1);
  if (!existing) {
    throw new ApplicationError('NOT_FOUND', 'Network not found.', 404);
  }

  const [updated] = await db
    .update(networks)
    .set({
      displayName: input.displayName ?? existing.displayName,
      name: input.displayName ?? existing.name,
      slug: input.slug ?? existing.slug,
      logoRef: input.logoRef === undefined ? existing.logoRef : input.logoRef,
      brandColorHex: input.brandColorHex ?? existing.brandColorHex,
      isActive: input.isActive ?? existing.isActive,
      isInMaintenance: input.isInMaintenance ?? existing.isInMaintenance,
      maintenanceMessage:
        input.maintenanceMessage === undefined
          ? existing.maintenanceMessage
          : input.maintenanceMessage,
      sortOrder: input.sortOrder ?? existing.sortOrder,
      updatedAt: new Date(),
    })
    .where(eq(networks.id, networkId))
    .returning();

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: 'NETWORK_UPDATED',
    resourceType: 'Network',
    resourceId: networkId,
    ipAddress,
    metadata: {
      code: updated.code,
      isActive: updated.isActive,
      isInMaintenance: updated.isInMaintenance,
      sortOrder: updated.sortOrder,
    },
  });

  invalidateCatalogueCache();
  return updated;
}

/**
 * Admin: Categories Management
 */
export async function listAllCategories() {
  await ensureCoreCatalogueRecords();
  const db = getDb();
  return db
    .select()
    .from(bundleCategories)
    .orderBy(asc(bundleCategories.sortOrder), asc(bundleCategories.name));
}

export async function createAdminCategory(
  adminCtx: AuthenticatedContext,
  input: { code: string; name: string; description?: string | null; sortOrder: number },
  ipAddress?: string | null,
) {
  await ensureCoreCatalogueRecords();
  const db = getDb();

  const [existing] = await db
    .select({ id: bundleCategories.id })
    .from(bundleCategories)
    .where(eq(bundleCategories.code, input.code))
    .limit(1);

  if (existing) {
    throw new ApplicationError('CONFLICT', `Category code "${input.code}" already exists.`, 409);
  }

  const [created] = await db
    .insert(bundleCategories)
    .values({
      code: input.code,
      name: input.name,
      description: input.description ?? null,
      isSystem: false,
      isActive: true,
      sortOrder: input.sortOrder,
    })
    .returning();

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: 'BUNDLE_CATEGORY_CREATED',
    resourceType: 'BundleCategory',
    resourceId: created.id,
    ipAddress,
    metadata: { code: created.code, name: created.name },
  });

  invalidateCatalogueCache();
  return created;
}

/**
 * Admin: Bundle Catalogue & Pricing Management
 */
export async function listAdminBundles(params: {
  page: number;
  pageSize: number;
  network: 'ALL' | NetworkCode;
  category: string;
  status: 'ALL' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  q: string;
}) {
  await ensureCoreCatalogueRecords();
  const db = getDb();
  const now = new Date();

  const allNetworks = await db
    .select()
    .from(networks)
    .orderBy(asc(networks.sortOrder), asc(networks.name));
  const networkMap = new Map(allNetworks.map((n) => [n.id, n]));

  const filters: SQL[] = [];
  if (params.network !== 'ALL') {
    const net = allNetworks.find((n) => n.code === params.network);
    if (net) filters.push(eq(dataBundles.networkId, net.id));
  }
  if (params.category && params.category !== 'ALL') {
    filters.push(eq(dataBundles.category, params.category));
  }
  if (params.status === 'ACTIVE') {
    filters.push(and(eq(dataBundles.isActive, true), eq(dataBundles.isArchived, false))!);
  } else if (params.status === 'INACTIVE') {
    filters.push(and(eq(dataBundles.isActive, false), eq(dataBundles.isArchived, false))!);
  } else if (params.status === 'ARCHIVED') {
    filters.push(eq(dataBundles.isArchived, true));
  }
  if (params.q.length > 0) {
    const pattern = `%${params.q}%`;
    const searchCond = or(
      ilike(dataBundles.name, pattern),
      ilike(dataBundles.sku, pattern),
      ilike(dataBundles.category, pattern),
    );
    if (searchCond) filters.push(searchCond);
  }

  const whereClause = filters.length > 0 ? and(...filters) : undefined;
  const offset = (params.page - 1) * params.pageSize;

  const [countRow] = await db
    .select({ total: sql<string>`COUNT(*)` })
    .from(dataBundles)
    .where(whereClause);

  const rows = await db
    .select()
    .from(dataBundles)
    .where(whereClause)
    .orderBy(asc(dataBundles.displayOrder), desc(dataBundles.updatedAt))
    .limit(params.pageSize)
    .offset(offset);

  const bundleIds = rows.map((r) => r.id);
  const pricingRows =
    bundleIds.length > 0
      ? await db
          .select()
          .from(bundlePricingConfigs)
          .where(inArray(bundlePricingConfigs.dataBundleId, bundleIds))
          .orderBy(desc(bundlePricingConfigs.version))
      : [];

  const orderCounts =
    bundleIds.length > 0
      ? await db
          .select({
            dataBundleId: orders.dataBundleId,
            total: sql<string>`COUNT(*)`,
          })
          .from(orders)
          .where(inArray(orders.dataBundleId, bundleIds))
          .groupBy(orders.dataBundleId)
      : [];

  const orderCountMap = new Map(orderCounts.map((o) => [o.dataBundleId, Number(o.total ?? 0)]));
  const activeRules = await db.select().from(pricingRules).where(eq(pricingRules.isActive, true));
  const engineRules = mapRulesToEngine(activeRules);

  const bundles = rows.map((b) => {
    const net = networkMap.get(b.networkId)!;
    const bundleConfigs = pricingRows.filter((p) => p.dataBundleId === b.id);
    const activeConfig = pickEffectiveConfig(bundleConfigs, now);
    const latestConfig = bundleConfigs[0] ?? null;

    const customerQuote = calculateBundlePriceQuote({
      network: {
        id: net.id,
        code: net.code as NetworkCode,
        displayName: net.displayName || net.name,
        isActive: net.isActive,
        isInMaintenance: net.isInMaintenance,
      },
      bundle: {
        id: b.id,
        networkId: b.networkId,
        sku: b.sku,
        name: b.name,
        category: b.category,
        allowanceMb: b.allowanceMb,
        validityDays: b.validityDays,
        validityLabel: b.validityLabel,
        isActive: b.isActive,
        isArchived: b.isArchived,
      },
      pricingConfig: activeConfig,
      pricingRules: engineRules,
      caller: { role: AccountRole.CUSTOMER },
      now,
    });

    const resellerQuote = calculateBundlePriceQuote({
      network: {
        id: net.id,
        code: net.code as NetworkCode,
        displayName: net.displayName || net.name,
        isActive: net.isActive,
        isInMaintenance: net.isInMaintenance,
      },
      bundle: {
        id: b.id,
        networkId: b.networkId,
        sku: b.sku,
        name: b.name,
        category: b.category,
        allowanceMb: b.allowanceMb,
        validityDays: b.validityDays,
        validityLabel: b.validityLabel,
        isActive: b.isActive,
        isArchived: b.isArchived,
      },
      pricingConfig: activeConfig,
      pricingRules: engineRules,
      caller: {
        role: AccountRole.RESELLER,
        accountStatus: AccountStatus.ACTIVE,
        resellerApprovalStatus: 'APPROVED',
        resellerTier: 'ENTERPRISE',
      },
      now,
    });

    return {
      id: b.id,
      networkId: b.networkId,
      networkCode: net.code as NetworkCode,
      networkName: net.displayName || net.name,
      sku: b.sku,
      name: b.name,
      category: b.category,
      allowanceMb: b.allowanceMb,
      validityDays: b.validityDays,
      validityLabel: b.validityLabel,
      description: b.description,
      isActive: b.isActive,
      isArchived: b.isArchived,
      isFeatured: b.isFeatured,
      displayOrder: b.displayOrder,
      orderReferenceCount: orderCountMap.get(b.id) ?? 0,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
      pricingConfig: latestConfig
        ? {
            id: latestConfig.id,
            customerPriceKobo: latestConfig.customerPriceKobo,
            resellerPriceKobo: latestConfig.resellerPriceKobo,
            promoCustomerPriceKobo: latestConfig.promoCustomerPriceKobo,
            promoResellerPriceKobo: latestConfig.promoResellerPriceKobo,
            promoStartsAt: latestConfig.promoStartsAt?.toISOString() ?? null,
            promoEndsAt: latestConfig.promoEndsAt?.toISOString() ?? null,
            isPromoActive: latestConfig.isPromoActive,
            minResellerTier: latestConfig.minResellerTier,
            minSellingPriceKobo: latestConfig.minSellingPriceKobo,
            effectiveFrom: latestConfig.effectiveFrom.toISOString(),
            effectiveTo: latestConfig.effectiveTo?.toISOString() ?? null,
            isActive: latestConfig.isActive,
            version: latestConfig.version,
          }
        : null,
      effectiveCustomerPriceKobo: customerQuote.finalPriceKobo,
      effectiveResellerPriceKobo: resellerQuote.finalPriceKobo,
    };
  });

  const totalItems = Number(countRow?.total ?? 0);

  return {
    bundles,
    pagination: {
      page: params.page,
      pageSize: params.pageSize,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / params.pageSize)),
    },
  };
}

async function syncDefaultPriceBooks(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  dataBundleId: string,
  customerPriceKobo: number,
  resellerPriceKobo: number,
) {
  const books = await tx.select().from(priceBooks).where(eq(priceBooks.isDefault, true));
  for (const book of books) {
    const targetPrice =
      book.targetRole === AccountRole.RESELLER ? resellerPriceKobo : customerPriceKobo;
    await tx
      .insert(bundlePrices)
      .values({
        priceBookId: book.id,
        dataBundleId,
        sellingPriceKobo: targetPrice,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [bundlePrices.priceBookId, bundlePrices.dataBundleId],
        set: {
          sellingPriceKobo: targetPrice,
          updatedAt: new Date(),
        },
      });
  }
}

export async function createAdminBundle(
  adminCtx: AuthenticatedContext,
  input: {
    networkId: string;
    sku: string;
    name: string;
    category: string;
    allowanceMb: number;
    validityDays: number;
    validityLabel: string;
    description?: string | null;
    isActive: boolean;
    isFeatured: boolean;
    displayOrder: number;
    customerPriceKobo: number;
    resellerPriceKobo: number;
    minSellingPriceKobo: number;
    minResellerTier?: ResellerTierCode | null;
    reason?: string;
  },
  ipAddress?: string | null,
) {
  await ensureCoreCatalogueRecords();
  const db = getDb();

  const [net] = await db.select().from(networks).where(eq(networks.id, input.networkId)).limit(1);
  if (!net) {
    throw new ApplicationError('NOT_FOUND', 'Selected network does not exist.', 404);
  }

  const [cat] = await db
    .select()
    .from(bundleCategories)
    .where(eq(bundleCategories.code, input.category))
    .limit(1);
  if (!cat) {
    throw new ApplicationError(
      'VALIDATION_ERROR',
      `Bundle category "${input.category}" does not exist. Create it first.`,
      400,
    );
  }

  const [dupSku] = await db
    .select({ id: dataBundles.id })
    .from(dataBundles)
    .where(eq(dataBundles.sku, input.sku))
    .limit(1);
  if (dupSku) {
    throw new ApplicationError('CONFLICT', `Bundle SKU "${input.sku}" already exists.`, 409);
  }

  const created = await db.transaction(async (tx) => {
    const [bundle] = await tx
      .insert(dataBundles)
      .values({
        networkId: input.networkId,
        sku: input.sku,
        name: input.name,
        category: input.category,
        allowanceMb: input.allowanceMb,
        validityDays: input.validityDays,
        validityLabel: input.validityLabel,
        description: input.description ?? null,
        isActive: input.isActive,
        isArchived: false,
        isFeatured: input.isFeatured,
        displayOrder: input.displayOrder,
      })
      .returning();

    await tx.insert(bundlePricingConfigs).values({
      dataBundleId: bundle.id,
      customerPriceKobo: input.customerPriceKobo,
      resellerPriceKobo: input.resellerPriceKobo,
      minSellingPriceKobo: input.minSellingPriceKobo,
      minResellerTier: input.minResellerTier ?? null,
      isActive: true,
      version: 1,
      updatedByUserId: adminCtx.userId,
    });

    await syncDefaultPriceBooks(tx, bundle.id, input.customerPriceKobo, input.resellerPriceKobo);

    const reasonText = input.reason?.trim() || 'Initial bundle catalogue creation';
    await tx.insert(pricingHistory).values([
      {
        dataBundleId: bundle.id,
        priceType: 'CUSTOMER_RETAIL',
        previousPriceKobo: null,
        newPriceKobo: input.customerPriceKobo,
        adminUserId: adminCtx.userId,
        reason: reasonText,
      },
      {
        dataBundleId: bundle.id,
        priceType: 'RESELLER',
        previousPriceKobo: null,
        newPriceKobo: input.resellerPriceKobo,
        adminUserId: adminCtx.userId,
        reason: reasonText,
      },
    ]);

    return bundle;
  });

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: 'BUNDLE_CREATED',
    resourceType: 'DataBundle',
    resourceId: created.id,
    ipAddress,
    metadata: {
      sku: created.sku,
      networkCode: net.code,
      customerPriceKobo: input.customerPriceKobo,
      resellerPriceKobo: input.resellerPriceKobo,
    },
  });

  invalidateCatalogueCache();
  return created;
}

export async function updateAdminBundle(
  adminCtx: AuthenticatedContext,
  bundleId: string,
  input: {
    networkId?: string;
    name?: string;
    category?: string;
    allowanceMb?: number;
    validityDays?: number;
    validityLabel?: string;
    description?: string | null;
    isActive?: boolean;
    isArchived?: boolean;
    isFeatured?: boolean;
    displayOrder?: number;
  },
  ipAddress?: string | null,
) {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(dataBundles)
    .where(eq(dataBundles.id, bundleId))
    .limit(1);

  if (!existing) {
    throw new ApplicationError('NOT_FOUND', 'Data bundle not found.', 404);
  }

  if (input.networkId) {
    const [net] = await db
      .select({ id: networks.id })
      .from(networks)
      .where(eq(networks.id, input.networkId))
      .limit(1);
    if (!net) throw new ApplicationError('NOT_FOUND', 'Target network does not exist.', 404);
  }

  if (input.category) {
    const [cat] = await db
      .select({ id: bundleCategories.id })
      .from(bundleCategories)
      .where(eq(bundleCategories.code, input.category))
      .limit(1);
    if (!cat) {
      throw new ApplicationError('VALIDATION_ERROR', `Category "${input.category}" does not exist.`, 400);
    }
  }

  const nextArchived = input.isArchived ?? existing.isArchived;
  const nextActive = nextArchived ? false : (input.isActive ?? existing.isActive);

  const [updated] = await db
    .update(dataBundles)
    .set({
      networkId: input.networkId ?? existing.networkId,
      name: input.name ?? existing.name,
      category: input.category ?? existing.category,
      allowanceMb: input.allowanceMb ?? existing.allowanceMb,
      validityDays: input.validityDays ?? existing.validityDays,
      validityLabel: input.validityLabel ?? existing.validityLabel,
      description: input.description === undefined ? existing.description : input.description,
      isActive: nextActive,
      isArchived: nextArchived,
      isFeatured: input.isFeatured ?? existing.isFeatured,
      displayOrder: input.displayOrder ?? existing.displayOrder,
      updatedAt: new Date(),
    })
    .where(eq(dataBundles.id, bundleId))
    .returning();

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: nextArchived ? 'BUNDLE_ARCHIVED' : 'BUNDLE_UPDATED',
    resourceType: 'DataBundle',
    resourceId: bundleId,
    ipAddress,
    metadata: {
      sku: updated.sku,
      isActive: updated.isActive,
      isArchived: updated.isArchived,
      isFeatured: updated.isFeatured,
    },
  });

  invalidateCatalogueCache();
  return updated;
}

export async function archiveBundleSafely(
  adminCtx: AuthenticatedContext,
  bundleId: string,
  ipAddress?: string | null,
) {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(dataBundles)
    .where(eq(dataBundles.id, bundleId))
    .limit(1);

  if (!existing) {
    throw new ApplicationError('NOT_FOUND', 'Data bundle not found.', 404);
  }

  const [orderRefCount] = await db
    .select({ total: sql<string>`COUNT(*)` })
    .from(orders)
    .where(eq(orders.dataBundleId, bundleId));

  const refs = Number(orderRefCount?.total ?? 0);

  const [archived] = await db
    .update(dataBundles)
    .set({
      isArchived: true,
      isActive: false,
      isFeatured: false,
      updatedAt: new Date(),
    })
    .where(eq(dataBundles.id, bundleId))
    .returning();

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: 'BUNDLE_ARCHIVED',
    resourceType: 'DataBundle',
    resourceId: bundleId,
    ipAddress,
    metadata: {
      sku: archived.sku,
      existingOrderReferences: refs,
    },
  });

  invalidateCatalogueCache();
  return { archived, existingOrderReferences: refs };
}

export async function bulkUpdateAdminBundles(
  adminCtx: AuthenticatedContext,
  input: {
    bundleIds: string[];
    action: 'ACTIVATE' | 'DEACTIVATE' | 'ARCHIVE' | 'RESTORE' | 'FEATURE' | 'UNFEATURE';
  },
  ipAddress?: string | null,
) {
  const db = getDb();
  const now = new Date();

  const patch = (() => {
    switch (input.action) {
      case 'ACTIVATE':
        return { isActive: true, isArchived: false, updatedAt: now };
      case 'DEACTIVATE':
        return { isActive: false, updatedAt: now };
      case 'ARCHIVE':
        return { isActive: false, isArchived: true, isFeatured: false, updatedAt: now };
      case 'RESTORE':
        return { isArchived: false, updatedAt: now };
      case 'FEATURE':
        return { isFeatured: true, updatedAt: now };
      case 'UNFEATURE':
        return { isFeatured: false, updatedAt: now };
    }
  })();

  const updated = await db.transaction(async (tx) => {
    return tx
      .update(dataBundles)
      .set(patch)
      .where(inArray(dataBundles.id, input.bundleIds))
      .returning({ id: dataBundles.id, sku: dataBundles.sku });
  });

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: `BUNDLE_BULK_${input.action}`,
    resourceType: 'DataBundleBatch',
    resourceId: `${updated.length}-bundles`,
    ipAddress,
    metadata: {
      action: input.action,
      affectedCount: updated.length,
    },
  });

  invalidateCatalogueCache();
  return updated;
}

/**
 * Admin: Pricing Schedules, Margin Rules & Immutable Pricing History
 * Strictly does NOT modify wallet_accounts or ledger_transactions.
 */
export async function updateAdminBundlePricing(
  adminCtx: AuthenticatedContext,
  input: {
    dataBundleId: string;
    customerPriceKobo: number;
    resellerPriceKobo: number;
    promoCustomerPriceKobo?: number | null;
    promoResellerPriceKobo?: number | null;
    promoStartsAt?: string | null;
    promoEndsAt?: string | null;
    isPromoActive: boolean;
    minResellerTier?: ResellerTierCode | null;
    minSellingPriceKobo: number;
    effectiveFrom?: string;
    effectiveTo?: string | null;
    reason: string;
  },
  ipAddress?: string | null,
) {
  const db = getDb();
  const [bundle] = await db
    .select()
    .from(dataBundles)
    .where(eq(dataBundles.id, input.dataBundleId))
    .limit(1);

  if (!bundle) {
    throw new ApplicationError('NOT_FOUND', 'Target data bundle not found.', 404);
  }

  const effectiveFromDate = input.effectiveFrom ? new Date(input.effectiveFrom) : new Date();
  const effectiveToDate = input.effectiveTo ? new Date(input.effectiveTo) : null;
  const isImmediate = effectiveFromDate.getTime() <= Date.now();

  const saved = await db.transaction(async (tx) => {
    const existingConfigs = await tx
      .select()
      .from(bundlePricingConfigs)
      .where(eq(bundlePricingConfigs.dataBundleId, bundle.id))
      .orderBy(desc(bundlePricingConfigs.version));

    const prevLatest = existingConfigs[0] ?? null;
    const nextVersion = (prevLatest?.version ?? 0) + 1;

    if (isImmediate) {
      await tx
        .update(bundlePricingConfigs)
        .set({ isActive: false, updatedAt: new Date() })
        .where(
          and(
            eq(bundlePricingConfigs.dataBundleId, bundle.id),
            eq(bundlePricingConfigs.isActive, true),
          ),
        );
    }

    const [createdConfig] = await tx
      .insert(bundlePricingConfigs)
      .values({
        dataBundleId: bundle.id,
        customerPriceKobo: input.customerPriceKobo,
        resellerPriceKobo: input.resellerPriceKobo,
        promoCustomerPriceKobo: input.promoCustomerPriceKobo ?? null,
        promoResellerPriceKobo: input.promoResellerPriceKobo ?? null,
        promoStartsAt: input.promoStartsAt ? new Date(input.promoStartsAt) : null,
        promoEndsAt: input.promoEndsAt ? new Date(input.promoEndsAt) : null,
        isPromoActive: input.isPromoActive,
        minResellerTier: input.minResellerTier ?? null,
        minSellingPriceKobo: input.minSellingPriceKobo,
        effectiveFrom: effectiveFromDate,
        effectiveTo: effectiveToDate,
        isActive: true,
        version: nextVersion,
        updatedByUserId: adminCtx.userId,
      })
      .returning();

    if (isImmediate) {
      await syncDefaultPriceBooks(
        tx,
        bundle.id,
        input.customerPriceKobo,
        input.resellerPriceKobo,
      );
    }

    const historyInserts: Array<typeof pricingHistory.$inferInsert> = [];
    if (!prevLatest || prevLatest.customerPriceKobo !== input.customerPriceKobo) {
      historyInserts.push({
        dataBundleId: bundle.id,
        priceType: 'CUSTOMER_RETAIL',
        previousPriceKobo: prevLatest?.customerPriceKobo ?? null,
        newPriceKobo: input.customerPriceKobo,
        adminUserId: adminCtx.userId,
        reason: input.reason,
      });
    }
    if (!prevLatest || prevLatest.resellerPriceKobo !== input.resellerPriceKobo) {
      historyInserts.push({
        dataBundleId: bundle.id,
        priceType: 'RESELLER',
        previousPriceKobo: prevLatest?.resellerPriceKobo ?? null,
        newPriceKobo: input.resellerPriceKobo,
        adminUserId: adminCtx.userId,
        reason: input.reason,
      });
    }
    if (
      (prevLatest?.promoCustomerPriceKobo ?? null) !== (input.promoCustomerPriceKobo ?? null) ||
      (prevLatest?.isPromoActive ?? false) !== input.isPromoActive
    ) {
      historyInserts.push({
        dataBundleId: bundle.id,
        priceType: 'PROMO_CUSTOMER',
        previousPriceKobo: prevLatest?.promoCustomerPriceKobo ?? null,
        newPriceKobo: input.promoCustomerPriceKobo ?? null,
        newMetadata: { isPromoActive: input.isPromoActive },
        adminUserId: adminCtx.userId,
        reason: input.reason,
      });
    }
    if ((prevLatest?.promoResellerPriceKobo ?? null) !== (input.promoResellerPriceKobo ?? null)) {
      historyInserts.push({
        dataBundleId: bundle.id,
        priceType: 'PROMO_RESELLER',
        previousPriceKobo: prevLatest?.promoResellerPriceKobo ?? null,
        newPriceKobo: input.promoResellerPriceKobo ?? null,
        adminUserId: adminCtx.userId,
        reason: input.reason,
      });
    }
    if ((prevLatest?.minSellingPriceKobo ?? 0) !== input.minSellingPriceKobo) {
      historyInserts.push({
        dataBundleId: bundle.id,
        priceType: 'MINIMUM_SELLING',
        previousPriceKobo: prevLatest?.minSellingPriceKobo ?? null,
        newPriceKobo: input.minSellingPriceKobo,
        adminUserId: adminCtx.userId,
        reason: input.reason,
      });
    }

    if (historyInserts.length > 0) {
      await tx.insert(pricingHistory).values(historyInserts);
    }

    return createdConfig;
  });

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: 'BUNDLE_PRICING_UPDATED',
    resourceType: 'BundlePricingConfig',
    resourceId: saved.id,
    ipAddress,
    metadata: {
      dataBundleId: bundle.id,
      sku: bundle.sku,
      version: saved.version,
      customerPriceKobo: saved.customerPriceKobo,
      resellerPriceKobo: saved.resellerPriceKobo,
      isPromoActive: saved.isPromoActive,
    },
  });

  invalidateCatalogueCache();
  return saved;
}

export async function upsertAdminPricingRule(
  adminCtx: AuthenticatedContext,
  input: {
    code: string;
    name: string;
    scope: 'GLOBAL' | 'NETWORK' | 'BUNDLE';
    networkId?: string | null;
    dataBundleId?: string | null;
    targetRole: 'CUSTOMER' | 'RESELLER';
    resellerTier?: ResellerTierCode | null;
    markupType: 'FIXED_KOBO' | 'PERCENTAGE_BPS';
    fixedMarkupKobo: number;
    percentageMarkupBps: number;
    minSellingPriceKobo: number;
    priority: number;
    isActive: boolean;
    effectiveFrom?: string;
    effectiveTo?: string | null;
    reason: string;
  },
  ipAddress?: string | null,
) {
  const db = getDb();

  if (input.scope === 'NETWORK' && input.networkId) {
    const [net] = await db
      .select({ id: networks.id })
      .from(networks)
      .where(eq(networks.id, input.networkId))
      .limit(1);
    if (!net) throw new ApplicationError('NOT_FOUND', 'Target network not found.', 404);
  }
  if (input.scope === 'BUNDLE' && input.dataBundleId) {
    const [b] = await db
      .select({ id: dataBundles.id })
      .from(dataBundles)
      .where(eq(dataBundles.id, input.dataBundleId))
      .limit(1);
    if (!b) throw new ApplicationError('NOT_FOUND', 'Target bundle not found.', 404);
  }

  const effectiveFromDate = input.effectiveFrom ? new Date(input.effectiveFrom) : new Date();
  const effectiveToDate = input.effectiveTo ? new Date(input.effectiveTo) : null;

  const saved = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(pricingRules)
      .where(eq(pricingRules.code, input.code))
      .limit(1);

    let ruleRow: typeof pricingRules.$inferSelect;
    if (existing) {
      const [updated] = await tx
        .update(pricingRules)
        .set({
          name: input.name,
          scope: input.scope,
          networkId: input.scope === 'NETWORK' ? (input.networkId ?? null) : null,
          dataBundleId: input.scope === 'BUNDLE' ? (input.dataBundleId ?? null) : null,
          targetRole: input.targetRole,
          resellerTier: input.targetRole === 'RESELLER' ? (input.resellerTier ?? null) : null,
          markupType: input.markupType,
          fixedMarkupKobo: input.fixedMarkupKobo,
          percentageMarkupBps: input.percentageMarkupBps,
          minSellingPriceKobo: input.minSellingPriceKobo,
          priority: input.priority,
          isActive: input.isActive,
          version: existing.version + 1,
          effectiveFrom: effectiveFromDate,
          effectiveTo: effectiveToDate,
          updatedByUserId: adminCtx.userId,
          updatedAt: new Date(),
        })
        .where(eq(pricingRules.id, existing.id))
        .returning();
      ruleRow = updated;
    } else {
      const [created] = await tx
        .insert(pricingRules)
        .values({
          code: input.code,
          name: input.name,
          scope: input.scope,
          networkId: input.scope === 'NETWORK' ? (input.networkId ?? null) : null,
          dataBundleId: input.scope === 'BUNDLE' ? (input.dataBundleId ?? null) : null,
          targetRole: input.targetRole,
          resellerTier: input.targetRole === 'RESELLER' ? (input.resellerTier ?? null) : null,
          markupType: input.markupType,
          fixedMarkupKobo: input.fixedMarkupKobo,
          percentageMarkupBps: input.percentageMarkupBps,
          minSellingPriceKobo: input.minSellingPriceKobo,
          priority: input.priority,
          isActive: input.isActive,
          version: 1,
          effectiveFrom: effectiveFromDate,
          effectiveTo: effectiveToDate,
          updatedByUserId: adminCtx.userId,
        })
        .returning();
      ruleRow = created;
    }

    await tx.insert(pricingHistory).values({
      dataBundleId: ruleRow.dataBundleId,
      pricingRuleId: ruleRow.id,
      priceType: 'RULE_MARKUP',
      previousPriceKobo: existing?.fixedMarkupKobo ?? null,
      newPriceKobo: ruleRow.fixedMarkupKobo,
      previousMetadata: existing
        ? {
            markupType: existing.markupType,
            percentageMarkupBps: existing.percentageMarkupBps,
            minSellingPriceKobo: existing.minSellingPriceKobo,
            isActive: existing.isActive,
          }
        : null,
      newMetadata: {
        markupType: ruleRow.markupType,
        percentageMarkupBps: ruleRow.percentageMarkupBps,
        minSellingPriceKobo: ruleRow.minSellingPriceKobo,
        isActive: ruleRow.isActive,
      },
      adminUserId: adminCtx.userId,
      reason: input.reason,
    });

    return ruleRow;
  });

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: 'PRICING_RULE_SAVED',
    resourceType: 'PricingRule',
    resourceId: saved.id,
    ipAddress,
    metadata: {
      code: saved.code,
      scope: saved.scope,
      targetRole: saved.targetRole,
      markupType: saved.markupType,
      version: saved.version,
    },
  });

  invalidateCatalogueCache();
  return saved;
}

export async function getAdminPricingAndHistory(params: {
  bundleId?: string;
  limit?: number;
}) {
  const db = getDb();
  const limit = Math.min(Math.max(params.limit ?? 40, 1), 100);

  const rules = await db
    .select()
    .from(pricingRules)
    .orderBy(asc(pricingRules.priority), desc(pricingRules.updatedAt));

  const historyFilters: SQL[] = [];
  if (params.bundleId) {
    historyFilters.push(eq(pricingHistory.dataBundleId, params.bundleId));
  }

  const historyRows = await db
    .select({
      id: pricingHistory.id,
      dataBundleId: pricingHistory.dataBundleId,
      bundleSku: dataBundles.sku,
      bundleName: dataBundles.name,
      pricingRuleId: pricingHistory.pricingRuleId,
      priceType: pricingHistory.priceType,
      previousPriceKobo: pricingHistory.previousPriceKobo,
      newPriceKobo: pricingHistory.newPriceKobo,
      previousMetadata: pricingHistory.previousMetadata,
      newMetadata: pricingHistory.newMetadata,
      adminUserId: pricingHistory.adminUserId,
      adminName: users.name,
      adminEmail: users.email,
      reason: pricingHistory.reason,
      createdAt: pricingHistory.createdAt,
    })
    .from(pricingHistory)
    .leftJoin(dataBundles, eq(dataBundles.id, pricingHistory.dataBundleId))
    .innerJoin(users, eq(users.id, pricingHistory.adminUserId))
    .where(historyFilters.length > 0 ? and(...historyFilters) : undefined)
    .orderBy(desc(pricingHistory.createdAt))
    .limit(limit);

  return {
    rules: rules.map((r) => ({
      ...r,
      effectiveFrom: r.effectiveFrom.toISOString(),
      effectiveTo: r.effectiveTo?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
    history: historyRows.map((h) => ({
      ...h,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

/**
 * Admin: Supplier Product Mapping Architecture (Confidential to Admins Only)
 */
export async function listAdminSupplierMappings() {
  await ensureCoreCatalogueRecords();
  const db = getDb();

  const defaultSuppliers = [
    {
      code: 'AGGREGATOR_PRIMARY',
      name: 'Primary Nigerian Data Aggregator (Adapter Slot)',
      priorityOrder: 1,
      isActive: false,
      timeoutMs: 15000,
    },
    {
      code: 'AGGREGATOR_FAILOVER',
      name: 'Secondary Failover Supplier (Adapter Slot)',
      priorityOrder: 2,
      isActive: false,
      timeoutMs: 15000,
    },
  ];

  for (const sup of defaultSuppliers) {
    await db
      .insert(suppliers)
      .values(sup)
      .onConflictDoNothing({ target: suppliers.code });
  }

  const supplierRows = await db.select().from(suppliers).orderBy(asc(suppliers.priorityOrder));
  const bundleRows = await db
    .select({
      id: dataBundles.id,
      sku: dataBundles.sku,
      name: dataBundles.name,
      category: dataBundles.category,
      networkCode: networks.code,
    })
    .from(dataBundles)
    .innerJoin(networks, eq(networks.id, dataBundles.networkId))
    .where(eq(dataBundles.isArchived, false))
    .orderBy(asc(networks.sortOrder), asc(dataBundles.allowanceMb));

  const mappingRows = await db
    .select({
      id: supplierProductMappings.id,
      supplierId: supplierProductMappings.supplierId,
      supplierCode: suppliers.code,
      supplierName: suppliers.name,
      dataBundleId: supplierProductMappings.dataBundleId,
      bundleSku: dataBundles.sku,
      bundleName: dataBundles.name,
      networkCode: networks.code,
      externalProductCode: supplierProductMappings.externalProductCode,
      supplierProductName: supplierProductMappings.supplierProductName,
      supplierCategory: supplierProductMappings.supplierCategory,
      supplierCostKobo: supplierProductMappings.supplierCostKobo,
      supplierAvailabilityStatus: supplierProductMappings.supplierAvailabilityStatus,
      mappingStatus: supplierProductMappings.mappingStatus,
      confidenceScoreBps: supplierProductMappings.confidenceScoreBps,
      matchWarnings: supplierProductMappings.matchWarnings,
      lastSyncedAt: supplierProductMappings.lastSyncedAt,
      isActive: supplierProductMappings.isActive,
      updatedAt: supplierProductMappings.updatedAt,
    })
    .from(supplierProductMappings)
    .innerJoin(suppliers, eq(suppliers.id, supplierProductMappings.supplierId))
    .innerJoin(dataBundles, eq(dataBundles.id, supplierProductMappings.dataBundleId))
    .innerJoin(networks, eq(networks.id, dataBundles.networkId))
    .orderBy(asc(suppliers.priorityOrder), asc(dataBundles.sku));

  return {
    suppliers: supplierRows.map((s) => ({
      ...s,
      createdAt: s.createdAt.toISOString(),
    })),
    bundles: bundleRows,
    mappings: mappingRows.map((m) => ({
      ...m,
      lastSyncedAt: m.lastSyncedAt?.toISOString() ?? null,
      updatedAt: m.updatedAt.toISOString(),
    })),
  };
}

export async function upsertAdminSupplierMapping(
  adminCtx: AuthenticatedContext,
  input: {
    supplierId: string;
    dataBundleId: string;
    externalProductCode: string;
    supplierProductName?: string | null;
    supplierCategory?: string | null;
    supplierCostKobo?: number | null;
    supplierAvailabilityStatus: 'UNKNOWN' | 'AVAILABLE' | 'UNAVAILABLE' | 'SUSPENDED';
    mappingStatus: 'UNMAPPED' | 'DRAFT' | 'VERIFIED' | 'DISABLED';
    isActive: boolean;
  },
  ipAddress?: string | null,
) {
  const db = getDb();
  const [supplier] = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.id, input.supplierId))
    .limit(1);
  if (!supplier) {
    throw new ApplicationError('NOT_FOUND', 'Supplier integration slot not found.', 404);
  }

  const adapter = getSupplierAdapter(
    supplier.adapterKey === 'TEMPLATE' ? 'TEMPLATE' : supplier.adapterKey || supplier.code,
  );
  if (
    (input.mappingStatus === 'VERIFIED' || input.isActive) &&
    (adapter.meta.isTemplateOnly || !adapter.meta.isLiveCapable || supplier.integrationStatus !== 'VERIFIED')
  ) {
    throw new ApplicationError(
      'CONFLICT',
      'This supplier has no verified live capability; mappings must remain inactive and unverified.',
      409,
    );
  }

  const [bundle] = await db
    .select()
    .from(dataBundles)
    .where(eq(dataBundles.id, input.dataBundleId))
    .limit(1);
  if (!bundle) {
    throw new ApplicationError('NOT_FOUND', 'Data bundle not found.', 404);
  }

  const [saved] = await db
    .insert(supplierProductMappings)
    .values({
      supplierId: input.supplierId,
      dataBundleId: input.dataBundleId,
      externalProductCode: input.externalProductCode,
      supplierProductName: input.supplierProductName ?? null,
      supplierCategory: input.supplierCategory ?? null,
      supplierCostKobo: input.supplierCostKobo ?? null,
      supplierAvailabilityStatus: input.supplierAvailabilityStatus,
      mappingStatus: input.mappingStatus,
      lastSyncedAt: new Date(),
      isActive: input.isActive,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [supplierProductMappings.supplierId, supplierProductMappings.dataBundleId],
      set: {
        externalProductCode: input.externalProductCode,
        supplierProductName: input.supplierProductName ?? null,
        supplierCategory: input.supplierCategory ?? null,
        supplierCostKobo: input.supplierCostKobo ?? null,
        supplierAvailabilityStatus: input.supplierAvailabilityStatus,
        mappingStatus: input.mappingStatus,
        lastSyncedAt: new Date(),
        isActive: input.isActive,
        updatedAt: new Date(),
      },
    })
    .returning();

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: 'SUPPLIER_MAPPING_UPSERTED',
    resourceType: 'SupplierProductMapping',
    resourceId: saved.id,
    ipAddress,
    metadata: {
      supplierCode: supplier.code,
      bundleSku: bundle.sku,
      mappingStatus: saved.mappingStatus,
      hasKnownCost: saved.supplierCostKobo !== null,
    },
  });

  invalidateCatalogueCache();
  return saved;
}
