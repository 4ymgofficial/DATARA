/**
 * Supplier Product Synchronization and Mapping Engine (Phase 05)
 *
 * Automatically synchronizes and matches upstream supplier product catalogs
 * to DATARA's normalized data bundle catalog with confidence scoring and
 * mandatory admin approval workflows before any mapping is approved for routing.
 */

import { eq, and } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import { suppliers, dataBundles, supplierProductMappings, networks } from '@/services/database/schema';
import { getSupplierAdapter } from './registry';
import { recordAuditEvent } from '@/lib/security/audit';
import type { AuthenticatedContext } from '@/lib/security/auth-guards';
import { ApplicationError } from '@/lib/security/errors';
import type { NetworkCode } from '@/types/domain';

export interface ProductMatchResult {
  readonly dataBundleId: string;
  readonly bundleSku: string;
  readonly confidenceScoreBps: number;
  readonly matchWarnings: readonly string[];
}

export function evaluateProductMatch(
  remote: {
    network: NetworkCode;
    allowanceMb: number;
    validityDays: number;
    productName: string;
  },
  localBundles: readonly (typeof dataBundles.$inferSelect)[],
): ProductMatchResult | null {
  // Find matching network bundles
  const candidates = localBundles.filter((b) => b.allowanceMb === remote.allowanceMb);
  if (candidates.length === 0) {
    return {
      dataBundleId: localBundles[0]?.id ?? '',
      bundleSku: 'UNMATCHED',
      confidenceScoreBps: 0,
      matchWarnings: [`No local bundle found with allowance ${remote.allowanceMb}MB.`],
    };
  }

  // Exact validity match
  const exactValidity = candidates.find((c) => c.validityDays === remote.validityDays);
  if (exactValidity) {
    return {
      dataBundleId: exactValidity.id,
      bundleSku: exactValidity.sku,
      confidenceScoreBps: 9800, // 98% confidence
      matchWarnings: [],
    };
  }

  // Close allowance match
  const best = candidates[0]!;
  return {
    dataBundleId: best.id,
    bundleSku: best.sku,
    confidenceScoreBps: 7500, // 75% confidence
    matchWarnings: [`Validity mismatch: remote has ${remote.validityDays}d, local has ${best.validityDays}d. Requires review.`],
  };
}

export async function syncSupplierCatalogue(
  adminCtx: AuthenticatedContext,
  supplierId: string,
  ipAddress?: string | null,
): Promise<{ matchedCount: number; draftCount: number }> {
  const db = getDb();
  const [sup] = await db.select().from(suppliers).where(eq(suppliers.id, supplierId)).limit(1);
  if (!sup) {
    throw new ApplicationError('NOT_FOUND', 'Supplier not found.', 404);
  }

  const adapter = getSupplierAdapter(
    sup.adapterKey === 'TEMPLATE' ? 'TEMPLATE' : sup.adapterKey || sup.code,
  );
  if (adapter.meta.isTemplateOnly || !adapter.meta.isLiveCapable) {
    throw new ApplicationError(
      'CONFLICT',
      'Supplier catalogue sync is unavailable for a template-only adapter.',
      409,
    );
  }
  const remoteItems = await adapter.fetchRemoteCatalogue();
  const localBundles = await db.select().from(dataBundles).where(eq(dataBundles.isArchived, false));

  let matchedCount = 0;
  let draftCount = 0;

  await db.transaction(async (tx) => {
    for (const remote of remoteItems) {
      const match = evaluateProductMatch(
        {
          network: remote.network,
          allowanceMb: remote.allowanceMb,
          validityDays: remote.validityDays,
          productName: remote.productName,
        },
        localBundles,
      );

      if (!match || match.confidenceScoreBps === 0) {
        draftCount += 1;
        continue;
      }

      const isHighConfidence = match.confidenceScoreBps >= 9000;
      const initialStatus = isHighConfidence ? 'PENDING_REVIEW' : 'DRAFT';

      await tx
        .insert(supplierProductMappings)
        .values({
          supplierId,
          dataBundleId: match.dataBundleId,
          externalProductCode: remote.externalProductCode,
          supplierProductName: remote.productName,
          supplierCategory: remote.category,
          networkCode: remote.network,
          allowanceMb: remote.allowanceMb,
          validityDays: remote.validityDays,
          supplierCostKobo: remote.supplierCostKobo,
          supplierAvailabilityStatus: remote.isAvailable ? 'AVAILABLE' : 'UNAVAILABLE',
          mappingStatus: initialStatus,
          confidenceScoreBps: match.confidenceScoreBps,
          matchWarnings: match.matchWarnings as string[],
          lastSyncedAt: new Date(),
          isActive: true,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [supplierProductMappings.supplierId, supplierProductMappings.dataBundleId],
          set: {
            externalProductCode: remote.externalProductCode,
            supplierProductName: remote.productName,
            supplierCategory: remote.category,
            networkCode: remote.network,
            allowanceMb: remote.allowanceMb,
            validityDays: remote.validityDays,
            supplierCostKobo: remote.supplierCostKobo,
            supplierAvailabilityStatus: remote.isAvailable ? 'AVAILABLE' : 'UNAVAILABLE',
            confidenceScoreBps: match.confidenceScoreBps,
            matchWarnings: match.matchWarnings as string[],
            lastSyncedAt: new Date(),
            updatedAt: new Date(),
          },
        });

      if (isHighConfidence) matchedCount += 1;
      else draftCount += 1;
    }
  });

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: 'SUPPLIER_CATALOGUE_SYNCED',
    resourceType: 'Supplier',
    resourceId: supplierId,
    ipAddress,
    metadata: {
      supplierCode: sup.code,
      totalRemoteProducts: remoteItems.length,
      matchedCount,
      draftCount,
    },
  });

  return { matchedCount, draftCount };
}

export async function reviewSupplierMapping(
  adminCtx: AuthenticatedContext,
  mappingId: string,
  action: 'APPROVE' | 'REJECT' | 'DISABLE',
  rejectedReason?: string,
  ipAddress?: string | null,
) {
  const db = getDb();
  const [mapping] = await db
    .select()
    .from(supplierProductMappings)
    .where(eq(supplierProductMappings.id, mappingId))
    .limit(1);

  if (!mapping) {
    throw new ApplicationError('NOT_FOUND', 'Supplier product mapping not found.', 404);
  }

  if (action === 'APPROVE') {
    const [supplier] = await db
      .select({
        code: suppliers.code,
        adapterKey: suppliers.adapterKey,
        integrationStatus: suppliers.integrationStatus,
      })
      .from(suppliers)
      .where(eq(suppliers.id, mapping.supplierId))
      .limit(1);
    const adapter = supplier
      ? getSupplierAdapter(
          supplier.adapterKey === 'TEMPLATE' ? 'TEMPLATE' : supplier.adapterKey || supplier.code,
        )
      : null;
    if (!supplier || adapter?.meta.isTemplateOnly || !adapter?.meta.isLiveCapable || supplier.integrationStatus !== 'VERIFIED') {
      throw new ApplicationError(
        'CONFLICT',
        'A mapping cannot be approved until its supplier has verified documentation and live capability.',
        409,
      );
    }
  }

  const nextStatus = action === 'APPROVE' ? 'VERIFIED' : action === 'REJECT' ? 'REJECTED' : 'DISABLED';
  const isActive = action !== 'DISABLE' && action !== 'REJECT';

  const [updated] = await db
    .update(supplierProductMappings)
    .set({
      mappingStatus: nextStatus,
      isActive,
      approvedByUserId: action === 'APPROVE' ? adminCtx.userId : mapping.approvedByUserId,
      approvedAt: action === 'APPROVE' ? new Date() : mapping.approvedAt,
      rejectedReason: action === 'REJECT' ? rejectedReason ?? 'Rejected by administrator review.' : mapping.rejectedReason,
      updatedAt: new Date(),
    })
    .where(eq(supplierProductMappings.id, mappingId))
    .returning();

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: `SUPPLIER_MAPPING_${action}D`,
    resourceType: 'SupplierProductMapping',
    resourceId: mappingId,
    ipAddress,
    metadata: {
      mappingStatus: updated.mappingStatus,
      isActive: updated.isActive,
    },
  });

  return updated;
}
