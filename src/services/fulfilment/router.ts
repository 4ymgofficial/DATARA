/**
 * Smart Supplier Routing Engine (Phase 05)
 *
 * Implements intelligent multi-supplier routing strategies:
 * - BEST_RELIABILITY: Selects eligible supplier with strongest recent reliability score.
 * - LOWEST_ELIGIBLE_COST: Selects lowest-cost supplier supporting the requested bundle.
 * - ADMIN_PRIORITY: Uses administrator's configured priority order.
 * - BALANCED: Weights cost, reliability, response time, and priority.
 */

import { eq, and, asc } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import { suppliers, supplierProductMappings, supplierRoutingDecisions } from '@/services/database/schema';
import { recordAuditEvent } from '@/lib/security/audit';
import type { AuthenticatedContext } from '@/lib/security/auth-guards';
import { ApplicationError } from '@/lib/security/errors';
import type { RoutingStrategy, NetworkCode } from '@/types/domain';

export interface RouteSelectionInput {
  readonly dataBundleId: string;
  readonly networkCode: NetworkCode;
  readonly strategy?: RoutingStrategy;
  readonly orderId?: string;
  readonly isSimulation?: boolean;
  readonly requireLiveIntegration?: boolean;
}

export interface RouteSelectionResult {
  readonly selectedSupplierId: string | null;
  readonly supplierCode: string | null;
  readonly externalProductCode: string | null;
  readonly estimatedCostKobo: number | null;
  readonly strategyUsed: RoutingStrategy;
  readonly selectionReason: string;
  readonly candidatesEvaluated: number;
  readonly rejectedCandidates: ReadonlyArray<{
    readonly supplierId: string;
    readonly supplierCode: string;
    readonly reason: string;
  }>;
}

export async function selectOptimalSupplier(
  input: RouteSelectionInput,
  callerCtx?: AuthenticatedContext,
): Promise<RouteSelectionResult> {
  const db = getDb();
  const strategy = input.strategy ?? 'BALANCED';
  const isSimulation = input.isSimulation ?? true;

  // Fetch all active suppliers and verified product mappings for this bundle
  const activeSuppliers = await db
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.isActive, true), eq(suppliers.isSuspended, false)))
    .orderBy(asc(suppliers.priorityOrder));

  const mappings = await db
    .select()
    .from(supplierProductMappings)
    .where(
      and(
        eq(supplierProductMappings.dataBundleId, input.dataBundleId),
        eq(supplierProductMappings.mappingStatus, 'VERIFIED'),
        eq(supplierProductMappings.isActive, true),
      ),
    );

  const mappingMap = new Map(mappings.map((m) => [m.supplierId, m]));
  const rejectedCandidates: Array<{ supplierId: string; supplierCode: string; reason: string }> = [];
  const eligibleCandidates: Array<{
    supplier: (typeof activeSuppliers)[number];
    mapping: (typeof mappings)[number];
    costKobo: number;
    reliabilityBps: number;
    responseMs: number;
  }> = [];

  for (const sup of activeSuppliers) {
    // 0. Check integration readiness if live integration is strictly required
    if (input.requireLiveIntegration && sup.integrationStatus !== 'VERIFIED') {
      rejectedCandidates.push({
        supplierId: sup.id,
        supplierCode: sup.code,
        reason: `Supplier integration status is ${sup.integrationStatus}; live fulfilment requires VERIFIED integration.`,
      });
      continue;
    }

    // 1. Check if supplier supports requested network
    const supportsNetwork = (sup.supportedNetworks as string[]).includes(input.networkCode);
    if (!supportsNetwork) {
      rejectedCandidates.push({
        supplierId: sup.id,
        supplierCode: sup.code,
        reason: `Supplier does not support network ${input.networkCode}.`,
      });
      continue;
    }

    // 2. Check circuit breaker state
    if (sup.circuitState === 'OPEN') {
      const now = new Date();
      if (!sup.circuitNextRetryAt || sup.circuitNextRetryAt.getTime() > now.getTime()) {
        rejectedCandidates.push({
          supplierId: sup.id,
          supplierCode: sup.code,
          reason: 'Circuit breaker is OPEN.',
        });
        continue;
      }
    }

    // 3. Check product mapping
    const mapping = mappingMap.get(sup.id);
    if (!mapping || mapping.supplierAvailabilityStatus !== 'AVAILABLE') {
      rejectedCandidates.push({
        supplierId: sup.id,
        supplierCode: sup.code,
        reason: 'Missing verified product mapping or supplier reports product unavailable.',
      });
      continue;
    }

    eligibleCandidates.push({
      supplier: sup,
      mapping,
      costKobo: mapping.supplierCostKobo ?? 0,
      reliabilityBps: sup.reliabilityScoreBps,
      responseMs: sup.averageResponseMs ?? 300,
    });
  }

  if (eligibleCandidates.length === 0) {
    const result: RouteSelectionResult = {
      selectedSupplierId: null,
      supplierCode: null,
      externalProductCode: null,
      estimatedCostKobo: null,
      strategyUsed: strategy,
      selectionReason: 'No eligible suppliers found supporting this bundle with verified status.',
      candidatesEvaluated: activeSuppliers.length,
      rejectedCandidates,
    };

    await db.insert(supplierRoutingDecisions).values({
      orderId: input.orderId ?? null,
      dataBundleId: input.dataBundleId,
      networkCode: input.networkCode,
      strategy,
      selectedSupplierId: null,
      selectionReason: result.selectionReason,
      candidatesEvaluated: result.candidatesEvaluated,
      rejectedCandidates: result.rejectedCandidates as Array<{ supplierId: string; supplierCode: string; reason: string }>,
      isSimulation,
      createdByUserId: callerCtx?.userId ?? null,
    });

    return result;
  }

  // Sort candidates according to routing strategy
  eligibleCandidates.sort((a, b) => {
    switch (strategy) {
      case 'BEST_RELIABILITY':
        return b.reliabilityBps - a.reliabilityBps || a.supplier.priorityOrder - b.supplier.priorityOrder;
      case 'LOWEST_ELIGIBLE_COST':
        return a.costKobo - b.costKobo || b.reliabilityBps - a.reliabilityBps;
      case 'ADMIN_PRIORITY':
        return a.supplier.priorityOrder - b.supplier.priorityOrder;
      case 'BALANCED':
      default: {
        // Score = reliability weight (40%) + cost inverse weight (40%) + response time (20%)
        const scoreA = a.reliabilityBps * 0.4 - a.costKobo * 0.001 - a.responseMs * 0.1;
        const scoreB = b.reliabilityBps * 0.4 - b.costKobo * 0.001 - b.responseMs * 0.1;
        return scoreB - scoreA;
      }
    }
  });

  const best = eligibleCandidates[0]!;
  const selectionReason = `Selected ${best.supplier.code} using ${strategy} strategy (Cost: ₦${(best.costKobo / 100).toFixed(2)}, Reliability: ${(best.reliabilityBps / 100).toFixed(2)}%).`;

  await db.insert(supplierRoutingDecisions).values({
    orderId: input.orderId ?? null,
    dataBundleId: input.dataBundleId,
    networkCode: input.networkCode,
    strategy,
    selectedSupplierId: best.supplier.id,
    selectionReason,
    candidatesEvaluated: activeSuppliers.length,
    rejectedCandidates: rejectedCandidates as Array<{ supplierId: string; supplierCode: string; reason: string }>,
    isSimulation,
    createdByUserId: callerCtx?.userId ?? null,
  });

  return {
    selectedSupplierId: best.supplier.id,
    supplierCode: best.supplier.code,
    externalProductCode: best.mapping.externalProductCode,
    estimatedCostKobo: best.costKobo,
    strategyUsed: strategy,
    selectionReason,
    candidatesEvaluated: activeSuppliers.length,
    rejectedCandidates,
  };
}
