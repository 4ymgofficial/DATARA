/**
 * Phase 04 Telecom Data Catalogue, Network Management & Dynamic Pricing Engine Tests
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import {
  applyPercentageMarkupBps,
  calculateBundlePriceQuote,
  isResellerTierEligible,
  type PricingEngineBundleInput,
  type PricingEngineConfigInput,
  type PricingEngineNetworkInput,
  type PricingEngineRuleInput,
} from '../src/services/catalogue/pricing-engine';
import {
  getCatalogueCacheVersion,
  getOrSetPublicCatalogueCache,
  invalidateCatalogueCache,
} from '../src/services/catalogue/catalogue-cache';
import {
  bundleBulkActionSchema,
  bundlePricingUpdateSchema,
  catalogueQuerySchema,
  pricingRuleUpsertSchema,
  supplierMappingUpsertSchema,
} from '../src/lib/validation/schemas';
import { hasPermission } from '../src/lib/security/rbac';
import { AccountRole, AccountStatus, NetworkCode } from '../src/types/domain';
import { GET as getCatalogueBundlesRoute } from '../src/app/api/catalogue/bundles/route';
import { GET as getAdminBundlesRoute } from '../src/app/api/admin/bundles/route';

const BASE_NETWORK: PricingEngineNetworkInput = {
  id: '11111111-1111-4111-8111-111111111111',
  code: NetworkCode.MTN,
  displayName: 'MTN Nigeria',
  isActive: true,
  isInMaintenance: false,
  maintenanceMessage: null,
};

const BASE_BUNDLE: PricingEngineBundleInput = {
  id: '22222222-2222-4222-8222-222222222222',
  networkId: BASE_NETWORK.id,
  sku: 'MTN-SME-1GB-30D',
  name: 'MTN 1GB SME Data',
  category: 'SME',
  allowanceMb: 1024,
  validityDays: 30,
  validityLabel: '30 Days',
  isActive: true,
  isArchived: false,
};

const BASE_CONFIG: PricingEngineConfigInput = {
  id: '33333333-3333-4333-8333-333333333333',
  dataBundleId: BASE_BUNDLE.id,
  customerPriceKobo: 320_00,
  resellerPriceKobo: 270_00,
  promoCustomerPriceKobo: 290_00,
  promoResellerPriceKobo: 255_00,
  promoStartsAt: '2026-01-01T00:00:00.000Z',
  promoEndsAt: '2026-02-01T00:00:00.000Z',
  isPromoActive: true,
  minResellerTier: null,
  minSellingPriceKobo: 250_00,
  effectiveFrom: '2025-12-01T00:00:00.000Z',
  effectiveTo: null,
  isActive: true,
  version: 2,
};

test('applyPercentageMarkupBps uses exact integer basis-point rounding without floats', () => {
  // 500 bps = 5.00% of 30,000 kobo = 1,500 kobo
  assert.equal(applyPercentageMarkupBps(30_000, 500), 1_500);
  // 255 bps = 2.55% of 10,001 kobo = 255.0255 -> 255 kobo
  assert.equal(applyPercentageMarkupBps(10_001, 255), 255);
  // Half-up rounding: 5000 bps (50%) of 1 kobo = 0.5 -> 1 kobo
  assert.equal(applyPercentageMarkupBps(1, 5000), 1);
  assert.throws(() => applyPercentageMarkupBps(-100, 500));
  assert.throws(() => applyPercentageMarkupBps(1000, -10));
});

test('Pricing engine separates customer retail vs approved reseller rates and computes margin', () => {
  const outsidePromo = new Date('2026-03-01T00:00:00.000Z');

  const customerQuote = calculateBundlePriceQuote({
    network: BASE_NETWORK,
    bundle: BASE_BUNDLE,
    pricingConfig: BASE_CONFIG,
    caller: { role: AccountRole.CUSTOMER, accountStatus: AccountStatus.ACTIVE },
    now: outsidePromo,
  });

  assert.equal(customerQuote.finalPriceKobo, 320_00);
  assert.equal(customerQuote.retailBenchmarkKobo, 320_00);
  assert.equal(customerQuote.estimatedResellerMarginKobo, null);
  assert.equal(customerQuote.isPurchasablePreview, true);

  const resellerQuote = calculateBundlePriceQuote({
    network: BASE_NETWORK,
    bundle: BASE_BUNDLE,
    pricingConfig: BASE_CONFIG,
    caller: {
      role: AccountRole.RESELLER,
      accountStatus: AccountStatus.ACTIVE,
      resellerApprovalStatus: 'APPROVED',
      resellerTier: 'STANDARD',
    },
    now: outsidePromo,
  });

  assert.equal(resellerQuote.finalPriceKobo, 270_00);
  assert.equal(resellerQuote.retailBenchmarkKobo, 320_00);
  assert.equal(resellerQuote.estimatedResellerMarginKobo, 50_00);
  assert.equal(resellerQuote.isPurchasablePreview, true);
});

test('Pricing engine blocks pending/suspended resellers and enforces tier eligibility', () => {
  const now = new Date('2026-03-01T00:00:00.000Z');

  const pendingQuote = calculateBundlePriceQuote({
    network: BASE_NETWORK,
    bundle: BASE_BUNDLE,
    pricingConfig: BASE_CONFIG,
    caller: {
      role: AccountRole.RESELLER,
      accountStatus: AccountStatus.ACTIVE,
      resellerApprovalStatus: 'PENDING',
      resellerTier: 'ENTERPRISE',
    },
    now,
  });

  assert.equal(pendingQuote.isPurchasablePreview, false);
  assert.equal(pendingQuote.finalPriceKobo, 320_00);
  assert.equal(pendingQuote.estimatedResellerMarginKobo, null);

  const enterpriseConfig: PricingEngineConfigInput = {
    ...BASE_CONFIG,
    minResellerTier: 'ENTERPRISE',
  };

  assert.equal(isResellerTierEligible('STANDARD', 'ENTERPRISE'), false);
  assert.equal(isResellerTierEligible('ENTERPRISE', 'ENTERPRISE'), true);

  const deniedTierQuote = calculateBundlePriceQuote({
    network: BASE_NETWORK,
    bundle: BASE_BUNDLE,
    pricingConfig: enterpriseConfig,
    caller: {
      role: AccountRole.RESELLER,
      accountStatus: AccountStatus.ACTIVE,
      resellerApprovalStatus: 'APPROVED',
      resellerTier: 'STANDARD',
    },
    now,
  });

  assert.equal(deniedTierQuote.isPurchasablePreview, false);
  assert.match(deniedTierQuote.unavailabilityReason ?? '', /ENTERPRISE/i);
});

test('Pricing engine blocks deactivated/maintenance networks and inactive/archived bundles', () => {
  const now = new Date('2026-03-01T00:00:00.000Z');

  const maintenanceQuote = calculateBundlePriceQuote({
    network: { ...BASE_NETWORK, isInMaintenance: true, maintenanceMessage: 'MNO upgrade' },
    bundle: BASE_BUNDLE,
    pricingConfig: BASE_CONFIG,
    caller: { role: AccountRole.CUSTOMER },
    now,
  });
  assert.equal(maintenanceQuote.isPurchasablePreview, false);
  assert.match(maintenanceQuote.unavailabilityReason ?? '', /MNO upgrade/);

  const inactiveNetworkQuote = calculateBundlePriceQuote({
    network: { ...BASE_NETWORK, isActive: false },
    bundle: BASE_BUNDLE,
    pricingConfig: BASE_CONFIG,
    caller: { role: AccountRole.CUSTOMER },
    now,
  });
  assert.equal(inactiveNetworkQuote.isPurchasablePreview, false);

  const archivedBundleQuote = calculateBundlePriceQuote({
    network: BASE_NETWORK,
    bundle: { ...BASE_BUNDLE, isArchived: true },
    pricingConfig: BASE_CONFIG,
    caller: { role: AccountRole.CUSTOMER },
    now,
  });
  assert.equal(archivedBundleQuote.isPurchasablePreview, false);
});

test('Pricing engine enforces scope precedence (BUNDLE > NETWORK > GLOBAL) and floor price', () => {
  const now = new Date('2026-03-01T00:00:00.000Z');
  const rules: PricingEngineRuleInput[] = [
    {
      id: 'rule-global',
      code: 'GLOBAL-CUST-FIXED',
      name: 'Global fixed markup',
      scope: 'GLOBAL',
      targetRole: 'CUSTOMER',
      markupType: 'FIXED_KOBO',
      fixedMarkupKobo: 10_00,
      percentageMarkupBps: 0,
      minSellingPriceKobo: 200_00,
      priority: 100,
      isActive: true,
      version: 1,
      effectiveFrom: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'rule-network',
      code: 'NET-MTN-PCT',
      name: 'MTN percentage markup',
      scope: 'NETWORK',
      networkId: BASE_NETWORK.id,
      targetRole: 'CUSTOMER',
      markupType: 'PERCENTAGE_BPS',
      fixedMarkupKobo: 0,
      percentageMarkupBps: 1000, // 10%
      minSellingPriceKobo: 200_00,
      priority: 50,
      isActive: true,
      version: 1,
      effectiveFrom: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'rule-bundle',
      code: 'BUNDLE-FLOOR-TEST',
      name: 'Bundle specific markup & high floor',
      scope: 'BUNDLE',
      dataBundleId: BASE_BUNDLE.id,
      targetRole: 'CUSTOMER',
      markupType: 'FIXED_KOBO',
      fixedMarkupKobo: 15_00,
      percentageMarkupBps: 0,
      minSellingPriceKobo: 360_00,
      priority: 20,
      isActive: true,
      version: 3,
      effectiveFrom: '2026-01-01T00:00:00.000Z',
    },
  ];

  const quote = calculateBundlePriceQuote({
    network: BASE_NETWORK,
    bundle: BASE_BUNDLE,
    pricingConfig: BASE_CONFIG,
    pricingRules: rules,
    caller: { role: AccountRole.CUSTOMER },
    now,
  });

  // 320_00 + 15_00 = 335_00, clamped up to rule minSellingPriceKobo 360_00
  assert.equal(quote.pricingRuleCode, 'BUNDLE-FLOOR-TEST');
  assert.equal(quote.appliedMarkupKobo, 15_00);
  assert.equal(quote.finalPriceKobo, 360_00);
  assert.equal(quote.priceSource, 'RULE_OVERRIDE');
});

test('Pricing engine applies promo window when active and blocks promo below floor', () => {
  const insidePromo = new Date('2026-01-15T12:00:00.000Z');
  const activePromoQuote = calculateBundlePriceQuote({
    network: BASE_NETWORK,
    bundle: BASE_BUNDLE,
    pricingConfig: BASE_CONFIG,
    caller: { role: AccountRole.CUSTOMER },
    now: insidePromo,
  });

  assert.equal(activePromoQuote.promoApplied, true);
  assert.equal(activePromoQuote.finalPriceKobo, 290_00);
  assert.equal(activePromoQuote.priceSource, 'PROMO');

  const belowFloorPromoQuote = calculateBundlePriceQuote({
    network: BASE_NETWORK,
    bundle: BASE_BUNDLE,
    pricingConfig: {
      ...BASE_CONFIG,
      promoCustomerPriceKobo: 150_00, // below 250_00 minSellingPriceKobo
    },
    caller: { role: AccountRole.CUSTOMER },
    now: insidePromo,
  });

  assert.equal(belowFloorPromoQuote.promoApplied, false);
  assert.equal(belowFloorPromoQuote.finalPriceKobo, 320_00);
});

test('Catalogue & pricing Zod schemas validate kobo bounds, bulk confirmation, and filters', () => {
  assert.equal(
    bundlePricingUpdateSchema.safeParse({
      dataBundleId: BASE_BUNDLE.id,
      customerPriceKobo: -100,
      resellerPriceKobo: 250_00,
      reason: 'Invalid negative price test',
    }).success,
    false,
  );

  assert.equal(
    bundlePricingUpdateSchema.safeParse({
      dataBundleId: BASE_BUNDLE.id,
      customerPriceKobo: 200_00,
      resellerPriceKobo: 180_00,
      minSellingPriceKobo: 250_00,
      reason: 'Floor violation test',
    }).success,
    false,
  );

  assert.equal(
    bundleBulkActionSchema.safeParse({
      bundleIds: [BASE_BUNDLE.id],
      action: 'ARCHIVE',
      confirmed: false,
    }).success,
    false,
  );

  assert.equal(
    pricingRuleUpsertSchema.safeParse({
      code: 'NET-RULE-01',
      name: 'Network Rule Missing Network ID',
      scope: 'NETWORK',
      targetRole: 'CUSTOMER',
      markupType: 'FIXED_KOBO',
      fixedMarkupKobo: 10_00,
      reason: 'Missing network id check',
    }).success,
    false,
  );

  assert.equal(
    supplierMappingUpsertSchema.safeParse({
      supplierId: BASE_NETWORK.id,
      dataBundleId: BASE_BUNDLE.id,
      externalProductCode: 'SUP-MTN-1GB',
      supplierCostKobo: null,
      mappingStatus: 'DRAFT',
    }).success,
    true,
  );

  const validQuery = catalogueQuerySchema.parse({ network: 'ALL', category: 'SME' });
  assert.equal(validQuery.network, 'ALL');
  assert.equal(validQuery.category, 'SME');
});

test('Public catalogue cache serves hits and invalidates cleanly on admin updates', async () => {
  const initialVersion = getCatalogueCacheVersion();
  let loaderCalls = 0;

  const first = await getOrSetPublicCatalogueCache('test:public:catalogue', async () => {
    loaderCalls += 1;
    return { count: 4, call: loaderCalls };
  });
  const second = await getOrSetPublicCatalogueCache('test:public:catalogue', async () => {
    loaderCalls += 1;
    return { count: 4, call: loaderCalls };
  });

  assert.equal(first.call, 1);
  assert.equal(second.call, 1);

  const nextVersion = invalidateCatalogueCache();
  assert.equal(nextVersion, initialVersion + 1);

  const third = await getOrSetPublicCatalogueCache('test:public:catalogue', async () => {
    loaderCalls += 1;
    return { count: 5, call: loaderCalls };
  });
  assert.equal(third.call, 2);
});

test('RBAC isolates admin catalogue/supplier permissions from customer and reseller accounts', () => {
  assert.equal(hasPermission(AccountRole.ADMIN, 'admin:manage_pricing'), true);
  assert.equal(hasPermission(AccountRole.ADMIN, 'admin:manage_suppliers'), true);
  assert.equal(hasPermission(AccountRole.ADMIN, 'admin:manage_users'), true);

  assert.equal(hasPermission(AccountRole.CUSTOMER, 'admin:manage_pricing'), false);
  assert.equal(hasPermission(AccountRole.CUSTOMER, 'admin:manage_suppliers'), false);
  assert.equal(hasPermission(AccountRole.CUSTOMER, 'orders:create_wholesale'), false);

  assert.equal(hasPermission(AccountRole.RESELLER, 'admin:manage_pricing'), false);
  assert.equal(hasPermission(AccountRole.RESELLER, 'admin:manage_suppliers'), false);
  assert.equal(hasPermission(AccountRole.RESELLER, 'orders:create_wholesale'), true);
});

test('Catalogue & Admin routes fail closed (503) when PostgreSQL DATABASE_URL is unset', async () => {
  const prevDbUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const publicRes = await getCatalogueBundlesRoute(
      new NextRequest('http://localhost:3000/api/catalogue/bundles'),
    );
    assert.equal(publicRes.status, 503);

    const adminRes = await getAdminBundlesRoute(
      new NextRequest('http://localhost:3000/api/admin/bundles'),
    );
    assert.equal(adminRes.status, 503);
  } finally {
    if (prevDbUrl !== undefined) {
      process.env.DATABASE_URL = prevDbUrl;
    }
  }
});
