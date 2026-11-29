/**
 * Immutable Audit Logging Service
 *
 * Writes privileged administrative and security-critical actions to PostgreSQL.
 * Sensitive credentials, tokens, and raw passwords must NEVER be included in metadata.
 */

import { getDbOrNull } from '@/services/database/client';
import { auditEvents } from '@/services/database/schema';
import type { AccountRole } from '@/types/domain';

export interface AuditLogInput {
  readonly actorUserId: string | null;
  readonly actorRole: AccountRole | 'SYSTEM';
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly ipAddress?: string | null;
  readonly metadata?: Record<string, string | number | boolean | null>;
}

export function maskIpAddress(rawIp: string | null | undefined): string | null {
  if (!rawIp) return null;
  const trimmed = rawIp.split(',')[0]?.trim();
  if (!trimmed) return null;
  if (trimmed.includes('.')) {
    const parts = trimmed.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
    }
  }
  return trimmed.slice(0, 16) + '::';
}

export async function recordAuditEvent(input: AuditLogInput): Promise<void> {
  const db = getDbOrNull();
  if (!db) {
    return;
  }

  await db.insert(auditEvents).values({
    actorUserId: input.actorUserId,
    actorRole: input.actorRole,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    ipAddressMasked: maskIpAddress(input.ipAddress),
    metadata: input.metadata ?? {},
  });
}
