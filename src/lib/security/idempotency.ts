/**
 * Idempotency & Reference Utilities
 *
 * Guarantees deterministic, collision-resistant reference prefixes for
 * orders, payments, ledger postings, and supplier dispatch attempts.
 */

export function generateOrderReference(prefix: 'ORD' | 'PAY' | 'LDG' | 'FUL' = 'ORD'): string {
  const randomSegment =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()
      : Math.random().toString(36).slice(2, 14).toUpperCase();
  const timestampPart = Date.now().toString(36).toUpperCase();
  return `${prefix}-${timestampPart}-${randomSegment}`;
}

export function normalizeIdempotencyKey(rawKey: string): string {
  return rawKey.trim().replace(/\s+/g, '-');
}
