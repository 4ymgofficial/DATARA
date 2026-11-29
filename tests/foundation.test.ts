/**
 * Phase 01 Pure Logic Verification Tests
 *
 * Exercises kobo currency arithmetic, Zod Nigerian MSISDN validation,
 * and RBAC role boundaries.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { formatNairaFromKobo, koboToNaira, nairaToKobo } from '../src/lib/utils/currency';
import { nigerianPhoneSchema } from '../src/lib/validation/schemas';
import { hasPermission } from '../src/lib/security/rbac';
import { AccountRole } from '../src/types/domain';

test('Phase 01 foundation: integer kobo math, phone regex, and RBAC matrix', () => {
  // 1. Integer kobo conversion safety
  assert.equal(nairaToKobo(320.5), 32050);
  assert.equal(koboToNaira(145000), 1450);
  assert.match(formatNairaFromKobo(32000), /320\.00/);

  // 2. Nigerian phone validation
  assert.equal(nigerianPhoneSchema.safeParse('08031234567').success, true);
  assert.equal(nigerianPhoneSchema.safeParse('+2348031234567').success, true);
  assert.equal(nigerianPhoneSchema.safeParse('12345').success, false);

  // 3. RBAC isolation checks
  assert.equal(hasPermission(AccountRole.CUSTOMER, 'orders:create_retail'), true);
  assert.equal(hasPermission(AccountRole.CUSTOMER, 'admin:manage_suppliers'), false);
  assert.equal(hasPermission(AccountRole.RESELLER, 'orders:create_wholesale'), true);
  assert.equal(hasPermission(AccountRole.ADMIN, 'admin:manage_pricing'), true);
});
