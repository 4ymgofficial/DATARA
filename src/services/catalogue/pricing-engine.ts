/**
 * Centralized Server-Side Dynamic Pricing Engine (Phase 04)
 *
 * Pure integer-kobo pricing evaluation engine reusable across catalogue endpoints,
 * admin margin previews, and future Phase 05 order preparation.
 *
 * Guarantees:
 * - Zero floating-point monetary arithmetic (percentage markups use integer basis points).
 * - Server-authoritative evaluation of role, reseller approval, tier, promo window, and floor price.
 * - Never exposes upstream supplier wholesale costs to customers or ordinary resellers.
 */

import { ApplicationError } from '@/lib/security/errors';
import { assertIntegerKobo } from '@/lib/utils/currency';
import {
  AccountRole,
  AccountStatus,
  type AuthoritativePriceQuote,
  type KoboAmount,
  type MarkupType,
  type NetworkCode,
  type PricingRuleScope,
  type ResellerTierCode,
} from '@/types/domain';

export interface PricingEngineNetworkInput {
  readonly id: string;
  readonly code: NetworkCode;
  readonly displayName: string;
  readonly isActive: boolean;
  readonly isInMaintenance: boolean;
  readonly maintenanceMessage?: string | null;
}

export interface PricingEngineBundleInput {
  readonly id: string;
  readonly networkId: string;
  readonly sku: string;
  readonly name: string;
  readonly category: string;
  readonly allowanceMb: number;
  readonly validityDays: number;
  readonly validityLabel: string;
  readonly isActive: boolean;
  readonly isArchived: boolean;
}

export interface PricingEngineConfigInput {
  readonly id: string;
  readonly dataBundleId: string;
  readonly customerPriceKobo: KoboAmount;
  readonly resellerPriceKobo: KoboAmount;
  readonly promoCustomerPriceKobo?: KoboAmount | null;
  readonly promoResellerPriceKobo?: KoboAmount | null;
  readonly promoStartsAt?: Date | string | null;
  readonly promoEndsAt?: Date | string | null;
  readonly isPromoActive: boolean;
  readonly minResellerTier?: ResellerTierCode | null;
  readonly minSellingPriceKobo: KoboAmount;
  readonly effectiveFrom: Date | string;
  readonly effectiveTo?: Date | string | null;
  readonly isActive: boolean;
  readonly version: number;
}

export interface PricingEngineRuleInput {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly scope: PricingRuleScope;
  readonly networkId?: string | null;
  readonly dataBundleId?: string | null;
  readonly targetRole: 'CUSTOMER' | 'RESELLER';
  readonly resellerTier?: ResellerTierCode | null;
  readonly markupType: MarkupType;
  readonly fixedMarkupKobo: KoboAmount;
  readonly percentageMarkupBps: number;
  readonly minSellingPriceKobo: KoboAmount;
  readonly priority: number;
  readonly isActive: boolean;
  readonly version: number;
  readonly effectiveFrom: Date | string;
  readonly effectiveTo?: Date | string | null;
}

export interface PricingEngineCallerInput {
  readonly role: AccountRole | 'PUBLIC';
  readonly accountStatus?: AccountStatus;
  readonly resellerApprovalStatus?: 'PENDING' | 'APPROVED' | 'SUSPENDED' | null;
  readonly resellerTier?: ResellerTierCode | null;
}

const RESELLER_TIER_RANK: Record<ResellerTierCode, number> = {
  STANDARD: 1,
  WHOLESALE_PLUS: 2,
  ENTERPRISE: 3,
};

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isWithinWindow(
  now: Date,
  start: Date | string | null | undefined,
  end: Date | string | null | undefined,
): boolean {
  const startDate = toDate(start);
  const endDate = toDate(end);
  if (startDate && now.getTime() < startDate.getTime()) {
    return false;
  }
  if (endDate && now.getTime() >= endDate.getTime()) {
    return false;
  }
  return true;
}

/**
 * Integer-only percentage markup using basis points (100 bps = 1.00%, 10000 bps = 100.00%).
 * Uses half-up rounding via integer arithmetic without floating-point decimals.
 */
export function applyPercentageMarkupBps(baseKobo: KoboAmount, percentageMarkupBps: number): KoboAmount {
  assertIntegerKobo(baseKobo);
  if (baseKobo < 0) {
    throw new ApplicationError('VALIDATION_ERROR', 'Base price cannot be negative.', 400);
  }
  if (!Number.isSafeInteger(percentageMarkupBps) || percentageMarkupBps < 0) {
    throw new ApplicationError('VALIDATION_ERROR', 'Percentage markup basis points must be non-negative.', 400);
  }
  if (percentageMarkupBps === 0 || baseKobo === 0) {
    return 0;
  }
  const scaled = BigInt(baseKobo) * BigInt(percentageMarkupBps) + BigInt(5000);
  const markup = Number(scaled / BigInt(10000));
  assertIntegerKobo(markup);
  return markup;
}

export function isResellerTierEligible(
  callerTier: ResellerTierCode | null | undefined,
  requiredMinTier: ResellerTierCode | null | undefined,
): boolean {
  if (!requiredMinTier) return true;
  if (!callerTier) return false;
  return RESELLER_TIER_RANK[callerTier] >= RESELLER_TIER_RANK[requiredMinTier];
}

function resolveMatchingRule(
  rules: readonly PricingEngineRuleInput[],
  params: {
    targetRole: 'CUSTOMER' | 'RESELLER';
    networkId: string;
    bundleId: string;
    resellerTier: ResellerTierCode | null;
    now: Date;
  },
): PricingEngineRuleInput | null {
  const candidates = rules.filter((rule) => {
    if (!rule.isActive) return false;
    if (rule.targetRole !== params.targetRole) return false;
    if (!isWithinWindow(params.now, rule.effectiveFrom, rule.effectiveTo)) return false;

    if (rule.scope === 'BUNDLE' && rule.dataBundleId !== params.bundleId) return false;
    if (rule.scope === 'NETWORK' && rule.networkId !== params.networkId) return false;

    if (params.targetRole === 'RESELLER' && rule.resellerTier) {
      if (rule.resellerTier !== params.resellerTier) return false;
    }

    return true;
  });

  if (candidates.length === 0) return null;

  const scopeRank = (scope: PricingRuleScope): number => {
    if (scope === 'BUNDLE') return 3;
    if (scope === 'NETWORK') return 2;
    return 1;
  };

  candidates.sort((a, b) => {
    const scopeDiff = scopeRank(b.scope) - scopeRank(a.scope);
    if (scopeDiff !== 0) return scopeDiff;

    const tierSpecificityDiff = (b.resellerTier ? 1 : 0) - (a.resellerTier ? 1 : 0);
    if (tierSpecificityDiff !== 0) return tierSpecificityDiff;

    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.version - a.version;
  });

  return candidates[0] ?? null;
}

function evaluateRoleRate(params: {
  targetRole: 'CUSTOMER' | 'RESELLER';
  basePriceKobo: KoboAmount;
  promoPriceKobo: KoboAmount | null | undefined;
  config: PricingEngineConfigInput;
  networkId: string;
  bundleId: string;
  resellerTier: ResellerTierCode | null;
  rules: readonly PricingEngineRuleInput[];
  now: Date;
}): {
  basePriceKobo: KoboAmount;
  appliedMarkupKobo: KoboAmount;
  promoPriceKobo: KoboAmount | null;
  promoApplied: boolean;
  finalPriceKobo: KoboAmount;
  pricingRuleCode: string;
  pricingVersion: number;
  priceSource: AuthoritativePriceQuote['priceSource'];
} {
  assertIntegerKobo(params.basePriceKobo);
  assertIntegerKobo(params.config.minSellingPriceKobo);

  if (params.basePriceKobo < 0 || params.config.minSellingPriceKobo < 0) {
    throw new ApplicationError('VALIDATION_ERROR', 'Negative pricing values are not permitted.', 400);
  }

  const matchedRule = resolveMatchingRule(params.rules, {
    targetRole: params.targetRole,
    networkId: params.networkId,
    bundleId: params.bundleId,
    resellerTier: params.resellerTier,
    now: params.now,
  });

  let appliedMarkupKobo = 0;
  if (matchedRule) {
    assertIntegerKobo(matchedRule.fixedMarkupKobo);
    assertIntegerKobo(matchedRule.minSellingPriceKobo);
    if (matchedRule.fixedMarkupKobo < 0 || matchedRule.minSellingPriceKobo < 0) {
      throw new ApplicationError('VALIDATION_ERROR', 'Pricing rule contains negative kobo values.', 400);
    }

    if (matchedRule.markupType === 'FIXED_KOBO') {
      appliedMarkupKobo = matchedRule.fixedMarkupKobo;
    } else {
      appliedMarkupKobo = applyPercentageMarkupBps(
        params.basePriceKobo,
        matchedRule.percentageMarkupBps,
      );
    }
  }

  const floorKobo = Math.max(
    params.config.minSellingPriceKobo,
    matchedRule?.minSellingPriceKobo ?? 0,
  );

  const ruleAdjustedKobo = params.basePriceKobo + appliedMarkupKobo;
  const standardFinalKobo = Math.max(ruleAdjustedKobo, floorKobo);

  const promoEligibleWindow =
    params.config.isPromoActive &&
    params.promoPriceKobo !== null &&
    params.promoPriceKobo !== undefined &&
    params.promoPriceKobo >= 0 &&
    isWithinWindow(params.now, params.config.promoStartsAt, params.config.promoEndsAt);

  if (promoEligibleWindow && params.promoPriceKobo !== null && params.promoPriceKobo !== undefined) {
    assertIntegerKobo(params.promoPriceKobo);
    if (params.promoPriceKobo >= floorKobo) {
      return {
        basePriceKobo: params.basePriceKobo,
        appliedMarkupKobo: 0,
        promoPriceKobo: params.promoPriceKobo,
        promoApplied: true,
        finalPriceKobo: params.promoPriceKobo,
        pricingRuleCode: `PROMO-V${params.config.version}`,
        pricingVersion: params.config.version,
        priceSource: 'PROMO',
      };
    }
  }

  const effectiveStart = toDate(params.config.effectiveFrom);
  const priceSource: AuthoritativePriceQuote['priceSource'] = matchedRule
    ? 'RULE_OVERRIDE'
    : effectiveStart && effectiveStart.getTime() > 0 && params.config.version > 1
      ? 'SCHEDULED_BUNDLE_PRICE'
      : 'DEFAULT_PRICE';

  return {
    basePriceKobo: params.basePriceKobo,
    appliedMarkupKobo,
    promoPriceKobo: null,
    promoApplied: false,
    finalPriceKobo: standardFinalKobo,
    pricingRuleCode: matchedRule ? matchedRule.code : `BUNDLE-CFG-V${params.config.version}`,
    pricingVersion: matchedRule ? matchedRule.version : params.config.version,
    priceSource,
  };
}

/**
 * Computes the server-authoritative price quote for a bundle and verified caller context.
 */
export function calculateBundlePriceQuote(input: {
  network: PricingEngineNetworkInput;
  bundle: PricingEngineBundleInput;
  pricingConfig: PricingEngineConfigInput | null;
  pricingRules?: readonly PricingEngineRuleInput[];
  caller: PricingEngineCallerInput;
  now?: Date;
}): AuthoritativePriceQuote {
  const now = input.now ?? new Date();
  const rules = input.pricingRules ?? [];

  if (!input.pricingConfig) {
    return {
      bundleId: input.bundle.id,
      sku: input.bundle.sku,
      networkCode: input.network.code,
      networkName: input.network.displayName,
      bundleName: input.bundle.name,
      allowanceMb: input.bundle.allowanceMb,
      validityDays: input.bundle.validityDays,
      validityLabel: input.bundle.validityLabel,
      category: input.bundle.category,
      currency: 'NGN',
      audienceRole: input.caller.role,
      basePriceKobo: 0,
      appliedMarkupKobo: 0,
      promoPriceKobo: null,
      promoApplied: false,
      finalPriceKobo: 0,
      retailBenchmarkKobo: 0,
      estimatedResellerMarginKobo: null,
      pricingRuleCode: 'UNCONFIGURED',
      pricingVersion: 0,
      priceSource: 'DEFAULT_PRICE',
      isPurchasablePreview: false,
      unavailabilityReason: 'Bundle pricing has not been configured by administration.',
    };
  }

  const cfg = input.pricingConfig;

  const retailEval = evaluateRoleRate({
    targetRole: 'CUSTOMER',
    basePriceKobo: cfg.customerPriceKobo,
    promoPriceKobo: cfg.promoCustomerPriceKobo,
    config: cfg,
    networkId: input.network.id,
    bundleId: input.bundle.id,
    resellerTier: null,
    rules,
    now,
  });

  const isResellerCaller = input.caller.role === AccountRole.RESELLER;
  const isApprovedActiveReseller =
    isResellerCaller &&
    input.caller.accountStatus === AccountStatus.ACTIVE &&
    input.caller.resellerApprovalStatus === 'APPROVED';

  const tierEligible = isApprovedActiveReseller
    ? isResellerTierEligible(input.caller.resellerTier ?? 'STANDARD', cfg.minResellerTier)
    : false;

  const useResellerRate = isApprovedActiveReseller && tierEligible;

  const targetEval = useResellerRate
    ? evaluateRoleRate({
        targetRole: 'RESELLER',
        basePriceKobo: cfg.resellerPriceKobo,
        promoPriceKobo: cfg.promoResellerPriceKobo,
        config: cfg,
        networkId: input.network.id,
        bundleId: input.bundle.id,
        resellerTier: input.caller.resellerTier ?? 'STANDARD',
        rules,
        now,
      })
    : retailEval;

  let unavailabilityReason: string | null = null;
  if (!input.network.isActive) {
    unavailabilityReason = `${input.network.displayName} is currently deactivated.`;
  } else if (input.network.isInMaintenance) {
    unavailabilityReason = input.network.maintenanceMessage
      ? `${input.network.displayName} maintenance: ${input.network.maintenanceMessage}`
      : `${input.network.displayName} is currently undergoing network maintenance.`;
  } else if (input.bundle.isArchived) {
    unavailabilityReason = 'This data bundle has been archived.';
  } else if (!input.bundle.isActive) {
    unavailabilityReason = 'This data bundle is currently unavailable.';
  } else if (!cfg.isActive || !isWithinWindow(now, cfg.effectiveFrom, cfg.effectiveTo)) {
    unavailabilityReason = 'No active pricing window is currently effective for this bundle.';
  } else if (isResellerCaller && !isApprovedActiveReseller) {
    unavailabilityReason =
      'Reseller wholesale pricing requires an active, administrator-approved reseller account.';
  } else if (isApprovedActiveReseller && !tierEligible) {
    unavailabilityReason = `Wholesale pricing for this bundle requires ${cfg.minResellerTier} reseller tier.`;
  }

  const estimatedResellerMarginKobo = useResellerRate
    ? Math.max(0, retailEval.finalPriceKobo - targetEval.finalPriceKobo)
    : null;

  return {
    bundleId: input.bundle.id,
    sku: input.bundle.sku,
    networkCode: input.network.code,
    networkName: input.network.displayName,
    bundleName: input.bundle.name,
    allowanceMb: input.bundle.allowanceMb,
    validityDays: input.bundle.validityDays,
    validityLabel: input.bundle.validityLabel,
    category: input.bundle.category,
    currency: 'NGN',
    audienceRole: input.caller.role,
    basePriceKobo: targetEval.basePriceKobo,
    appliedMarkupKobo: targetEval.appliedMarkupKobo,
    promoPriceKobo: targetEval.promoPriceKobo,
    promoApplied: targetEval.promoApplied,
    finalPriceKobo: targetEval.finalPriceKobo,
    retailBenchmarkKobo: retailEval.finalPriceKobo,
    estimatedResellerMarginKobo,
    pricingRuleCode: targetEval.pricingRuleCode,
    pricingVersion: targetEval.pricingVersion,
    priceSource: targetEval.priceSource,
    isPurchasablePreview: unavailabilityReason === null,
    unavailabilityReason,
  };
}
