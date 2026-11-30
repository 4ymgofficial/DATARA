/**
 * Central Supplier Registry & Credential Management (Phase 05)
 *
 * Manages upstream suppliers, secure AES-256-GCM encrypted credentials at rest,
 * health checks, reliability scoring, and connection verification.
 */

import { eq, and, asc } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import { suppliers, supplierCredentials, supplierHealthLogs } from '@/services/database/schema';
import { encryptCredential, decryptCredential } from './encryption';
import type { StandardisedSupplierAdapter } from './adapters/base.adapter';
import { AbsVendorAdapter } from './adapters/abs-vendor.adapter';
import { MeleDataAdapter } from './adapters/mele-data.adapter';
import { VtuGateAdapter } from './adapters/vtugate.adapter';
import { TemplateSupplierAdapter } from './adapters/template.adapter';
import { recordAuditEvent } from '@/lib/security/audit';
import type { AuthenticatedContext } from '@/lib/security/auth-guards';
import { ApplicationError } from '@/lib/security/errors';
import { NetworkCode, FulfilmentStatus } from '@/types/domain';

export function getSupplierAdapter(
  code: string,
  _credentials?: Record<string, string>,
): StandardisedSupplierAdapter {
  const normalized = code.trim().toUpperCase();
  switch (normalized) {
    case 'ABS_VENDOR':
      return new AbsVendorAdapter();
    case 'MELE_DATA':
      return new MeleDataAdapter();
    case 'VTUGATE':
      return new VtuGateAdapter();
    case 'TEMPLATE':
    case 'AGGREGATOR_PRIMARY':
    case 'AGGREGATOR_FAILOVER':
      return new TemplateSupplierAdapter(normalized);
    default:
      throw new ApplicationError('VALIDATION_ERROR', `No supplier adapter is registered for ${code}.`, 400);
  }
}

export async function ensureDefaultSuppliersExist(): Promise<void> {
  const db = getDb();
  const defaults = [
    {
      code: 'ABS_VENDOR',
      name: 'ABS Vendor VTU Gateway',
      adapterKey: 'ABS_VENDOR',
      integrationStatus: 'TEMPLATE_ONLY' as const,
      priorityOrder: 1,
      isActive: false,
      apiBaseUrl: null,
      docsReferenceUrl: null,
      supportedNetworks: ['MTN', 'AIRTEL', 'GLO', '9MOBILE'],
      timeoutMs: 15000,
    },
    {
      code: 'MELE_DATA',
      name: 'Mele Data Hub',
      adapterKey: 'MELE_DATA',
      integrationStatus: 'TEMPLATE_ONLY' as const,
      priorityOrder: 2,
      isActive: false,
      apiBaseUrl: null,
      docsReferenceUrl: null,
      supportedNetworks: ['MTN', 'AIRTEL', 'GLO', '9MOBILE'],
      timeoutMs: 15000,
    },
    {
      code: 'VTUGATE',
      name: 'VTUGATE Enterprise Gateway',
      adapterKey: 'VTUGATE',
      integrationStatus: 'TEMPLATE_ONLY' as const,
      priorityOrder: 3,
      isActive: false,
      apiBaseUrl: 'https://api.vtugate.com',
      docsReferenceUrl: 'https://vtugate.com/docs',
      supportedNetworks: ['MTN', 'AIRTEL', 'GLO', '9MOBILE'],
      timeoutMs: 15000,
    },
  ];

  for (const sup of defaults) {
    await db
      .insert(suppliers)
      .values(sup)
      .onConflictDoNothing({ target: suppliers.code });
  }
}

export async function listAllSuppliersWithHealth() {
  await ensureDefaultSuppliersExist();
  const db = getDb();
  const rows = await db.select().from(suppliers).orderBy(asc(suppliers.priorityOrder));

  return rows.map((s) => {
    const meta = getSupplierAdapter(s.adapterKey).meta;
    return {
    id: s.id,
    code: s.code,
    name: s.name,
    adapterKey: s.adapterKey,
    integrationStatus: meta.isTemplateOnly ? 'TEMPLATE_ONLY' : s.integrationStatus,
    connectionStatus: meta.isTemplateOnly ? 'NOT_VERIFIED' : s.connectionStatus,
    priorityOrder: s.priorityOrder,
    isActive: s.isActive && !meta.isTemplateOnly,
    isTemplateOnly: meta.isTemplateOnly,
    isLiveCapable: meta.isLiveCapable,
    supportedServices: meta.supportedServices,
    isSuspended: s.isSuspended,
    suspensionReason: s.suspensionReason,
    timeoutMs: s.timeoutMs,
    rateLimitPerMinute: s.rateLimitPerMinute,
    apiBaseUrl: meta.apiBaseUrl,
    supportedNetworks: s.supportedNetworks as NetworkCode[],
    capabilities: s.capabilities,
    docsVerified: Boolean(meta.docsUrl),
    docsReferenceUrl: meta.docsUrl,
    lastHealthCheckAt: meta.isTemplateOnly ? null : s.lastHealthCheckAt?.toISOString() ?? null,
    lastHealthCheckStatus: meta.isTemplateOnly ? 'NOT_TESTED' : s.lastHealthCheckStatus,
    lastHealthCheckMessage: meta.isTemplateOnly ? 'Template adapter; no network request was made.' : s.lastHealthCheckMessage,
    averageResponseMs: meta.isTemplateOnly ? null : s.averageResponseMs,
    reliabilityScoreBps: meta.isTemplateOnly ? 0 : s.reliabilityScoreBps,
    totalAttempts: meta.isTemplateOnly ? 0 : s.totalAttempts,
    successfulAttempts: meta.isTemplateOnly ? 0 : s.successfulAttempts,
    failedAttempts: meta.isTemplateOnly ? 0 : s.failedAttempts,
    unknownAttempts: meta.isTemplateOnly ? 0 : s.unknownAttempts,
    availableBalanceKobo: meta.isTemplateOnly ? null : s.availableBalanceKobo,
    balanceSyncedAt: meta.isTemplateOnly ? null : s.balanceSyncedAt?.toISOString() ?? null,
    circuitState: s.circuitState,
    circuitOpenedAt: s.circuitOpenedAt?.toISOString() ?? null,
    circuitNextRetryAt: s.circuitNextRetryAt?.toISOString() ?? null,
    consecutiveFailures: s.consecutiveFailures,
    consecutiveTimeouts: s.consecutiveTimeouts,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    };
  });
}

function serializeEncryptedPayload(encrypted: ReturnType<typeof encryptCredential>): string {
  return `${encrypted.iv}:${encrypted.tag}:${encrypted.ciphertext}`;
}

export function parseEncryptedPayload(stored: string, fingerprint: string): {
  iv: string;
  tag: string;
  ciphertext: string;
  fingerprint: string;
} {
  const parts = stored.split(':');
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    return {
      iv: parts[0],
      tag: parts[1],
      ciphertext: parts[2],
      fingerprint,
    };
  }
  throw new ApplicationError('INTERNAL_ERROR', 'Stored credential envelope is malformed.', 500);
}

export async function getSupplierCredentials(supplierId: string): Promise<Record<string, string>> {
  const db = getDb();
  const rows = await db
    .select()
    .from(supplierCredentials)
    .where(eq(supplierCredentials.supplierId, supplierId));

  const out: Record<string, string> = {};
  for (const row of rows) {
    try {
      const decrypted = decryptCredential(parseEncryptedPayload(row.encryptedValue, row.keyFingerprint));
      if (row.keyName === 'API_KEY') {
        out.apiKey = decrypted;
      } else {
        out[row.keyName] = decrypted;
      }
    } catch {
      // Omit unreadable/corrupted credential without leaking ciphertext
    }
  }
  return out;
}

export async function upsertSupplierConfig(
  adminCtx: AuthenticatedContext,
  input: {
    supplierId: string;
    isActive: boolean;
    isSuspended: boolean;
    suspensionReason?: string | null;
    priorityOrder: number;
    timeoutMs: number;
    rateLimitPerMinute: number;
    apiBaseUrl?: string | null;
    supportedNetworks: NetworkCode[];
    apiKeyCredential?: string | null;
  },
  ipAddress?: string | null,
) {
  const db = getDb();
  const [existing] = await db.select().from(suppliers).where(eq(suppliers.id, input.supplierId)).limit(1);
  if (!existing) {
    throw new ApplicationError('NOT_FOUND', 'Supplier not found.', 404);
  }

  const meta = getSupplierAdapter(existing.adapterKey).meta;
  if (
    (input.isActive && (meta.isTemplateOnly || !meta.isLiveCapable || existing.integrationStatus !== 'VERIFIED')) ||
    (meta.isTemplateOnly && (
      Boolean(input.apiKeyCredential?.trim()) ||
      Boolean(input.apiBaseUrl && input.apiBaseUrl !== meta.apiBaseUrl)
    ))
  ) {
    throw new ApplicationError(
      'CONFLICT',
      'This supplier adapter is template-only. Live activation, credentials, and unverified endpoints are disabled.',
      409,
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(suppliers)
      .set({
        isActive: input.isActive,
        isSuspended: input.isSuspended,
        suspensionReason: input.suspensionReason ?? null,
        priorityOrder: input.priorityOrder,
        timeoutMs: input.timeoutMs,
        rateLimitPerMinute: input.rateLimitPerMinute,
        apiBaseUrl: meta.isTemplateOnly ? meta.apiBaseUrl : input.apiBaseUrl ?? existing.apiBaseUrl,
        supportedNetworks: input.supportedNetworks,
        integrationStatus: input.apiKeyCredential ? 'CONFIGURED' : existing.integrationStatus,
        updatedAt: new Date(),
      })
      .where(eq(suppliers.id, input.supplierId));

    if (input.apiKeyCredential && input.apiKeyCredential.trim().length > 0) {
      const encrypted = encryptCredential(input.apiKeyCredential.trim());
      const serialized = serializeEncryptedPayload(encrypted);
      await tx
        .insert(supplierCredentials)
        .values({
          supplierId: input.supplierId,
          keyName: 'API_KEY',
          encryptedValue: serialized,
          keyFingerprint: encrypted.fingerprint,
          keyVersion: 1,
          updatedByUserId: adminCtx.userId,
        })
        .onConflictDoUpdate({
          target: [supplierCredentials.supplierId, supplierCredentials.keyName],
          set: {
            encryptedValue: serialized,
            keyFingerprint: encrypted.fingerprint,
            updatedByUserId: adminCtx.userId,
            updatedAt: new Date(),
          },
        });
    }
  });

  await recordAuditEvent({
    actorUserId: adminCtx.userId,
    actorRole: adminCtx.role,
    action: 'SUPPLIER_CONFIG_UPDATED',
    resourceType: 'Supplier',
    resourceId: input.supplierId,
    ipAddress,
    metadata: {
      code: existing.code,
      isActive: input.isActive,
      isSuspended: input.isSuspended,
      priorityOrder: input.priorityOrder,
    },
  });

  return { success: true, supplierId: input.supplierId };
}

export async function runSupplierHealthCheck(supplierId: string): Promise<{
  connected: boolean;
  responseTimeMs: number;
  message: string;
}> {
  const db = getDb();
  const [sup] = await db.select().from(suppliers).where(eq(suppliers.id, supplierId)).limit(1);
  if (!sup) {
    throw new ApplicationError('NOT_FOUND', 'Supplier not found.', 404);
  }

  const adapterLookupKey = sup.adapterKey === 'TEMPLATE' ? 'TEMPLATE' : sup.adapterKey || sup.code;
  const adapter = getSupplierAdapter(adapterLookupKey);
  const checkResult = await adapter.verifyConnection();

  let balanceKobo: number | null = null;
  if (checkResult.reachable) {
    try {
      const bal = await adapter.getAccountBalance();
      balanceKobo = bal.availableBalanceKobo;
    } catch {
      // balance optional on health check
    }
  }

  const connStatus = checkResult.reachable ? 'CONNECTED' : 'DISCONNECTED';
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(suppliers)
      .set({
        connectionStatus: connStatus,
        lastHealthCheckAt: now,
        lastHealthCheckStatus: checkResult.reachable ? 'SUCCESS' : 'UNCONFIGURED_OR_UNREACHABLE',
        lastHealthCheckMessage: checkResult.message,
        averageResponseMs: checkResult.latencyMs,
        availableBalanceKobo: balanceKobo !== null ? balanceKobo : sup.availableBalanceKobo,
        balanceSyncedAt: balanceKobo !== null ? now : sup.balanceSyncedAt,
        updatedAt: now,
      })
      .where(eq(suppliers.id, supplierId));

    await tx.insert(supplierHealthLogs).values({
      supplierId,
      checkType: 'MANUAL_OR_SCHEDULED_HEALTH_CHECK',
      connectionStatus: connStatus,
      responseTimeMs: checkResult.latencyMs,
      httpStatus: checkResult.reachable ? 200 : 503,
      message: checkResult.message,
    });
  });

  return {
    connected: checkResult.reachable,
    responseTimeMs: checkResult.latencyMs,
    message: checkResult.message,
  };
}
