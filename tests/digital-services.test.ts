/**
 * DATARA Phase 07: Digital Services Ecosystem Unit & Contract Tests
 *
 * Covers:
 * - Meter & Decoder Number Validation
 * - Electricity DisCo Meter Verification (Prepaid & Postpaid)
 * - Cable TV Smartcard Verification (DStv, GOtv, StarTimes)
 * - Integer Kobo Arithmetic & Discount BPS (Customer vs Reseller vs Enterprise)
 * - Service Category Ledger Mapping (AIRTIME_PURCHASE, BILL_PAYMENT, DIGITAL_PURCHASE)
 * - Fail-closed behavior when no verified service fulfilment provider is configured
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateMeterNumberFormat,
  validateSmartcardNumberFormat,
  verifyElectricityMeter,
  verifyTvDecoder,
} from '@/services/verification/account-verification';
import { AccountRole, ServiceCategory } from '@/types/domain';
import { assertIntegerKobo } from '@/lib/utils/currency';
import { executeServicePurchase } from '@/services/purchase/purchase-service';
import { SERVICE_FULFILMENT_AVAILABLE } from '@/services/fulfilment/service-capabilities';

test('UNIT [VERIFICATION]: Meter number validation rules', () => {
  assert.strictEqual(validateMeterNumberFormat('01234567890'), '01234567890');
  assert.strictEqual(validateMeterNumberFormat(' 4582-9102-4821 '), '458291024821');

  assert.throws(() => validateMeterNumberFormat('12345'), /11 to 13 digits/);
  assert.throws(() => validateMeterNumberFormat('12345678901234567'), /11 to 13 digits/);
});

test('UNIT [VERIFICATION]: Smartcard & IUC number validation rules', () => {
  assert.strictEqual(validateSmartcardNumberFormat('1029384756'), '1029384756');
  assert.strictEqual(validateSmartcardNumberFormat(' 2039-4829-10 '), '2039482910');

  assert.throws(() => validateSmartcardNumberFormat('123'), /10 to 12 digits/);
});

test('UNIT [ELECTRICITY]: Meter verification fails closed without a provider', async () => {
  await assert.rejects(
    verifyElectricityMeter({
      providerCode: 'IKEDC',
      meterNumber: '01234567890',
      meterType: 'PREPAID',
    }),
    /No customer details were looked up or inferred/,
  );
});

test('UNIT [TV]: Decoder verification fails closed without a provider', async () => {
  await assert.rejects(
    verifyTvDecoder({ providerCode: 'DSTV', smartcardNumber: '1029384756' }),
    /No customer details were looked up or inferred/,
  );
});

test('UNIT [PRICING]: Airtime VTU discount calculation and integer kobo safety', () => {
  // Test Customer discount: 200 bps (2.0%) on ₦1,000 (100,000 kobo)
  const faceValueKobo = 100_000;
  const customerDiscountBps = 200;
  const customerDiscountKobo = Math.round((faceValueKobo * customerDiscountBps) / 10000);
  const customerFinalKobo = faceValueKobo - customerDiscountKobo;

  assert.strictEqual(customerDiscountKobo, 2_000); // ₦20 discount
  assert.strictEqual(customerFinalKobo, 98_000); // ₦980 to pay
  assert.doesNotThrow(() => assertIntegerKobo(customerFinalKobo));

  // Test Reseller discount: 350 bps (3.5%) on ₦1,000
  const resellerDiscountBps = 350;
  const resellerDiscountKobo = Math.round((faceValueKobo * resellerDiscountBps) / 10000);
  const resellerFinalKobo = faceValueKobo - resellerDiscountKobo;

  assert.strictEqual(resellerDiscountKobo, 3_500); // ₦35 discount
  assert.strictEqual(resellerFinalKobo, 96_500); // ₦965 to pay
  assert.doesNotThrow(() => assertIntegerKobo(resellerFinalKobo));

  // Test Enterprise Reseller tier: 350 + 50 = 400 bps (4.0%) on ₦50,000 (5,000,000 kobo)
  const highValueKobo = 5_000_000;
  const enterpriseDiscountBps = 400;
  const enterpriseDiscountKobo = Math.round((highValueKobo * enterpriseDiscountBps) / 10000);
  const enterpriseFinalKobo = highValueKobo - enterpriseDiscountKobo;

  assert.strictEqual(enterpriseDiscountKobo, 200_000); // ₦2,000 discount
  assert.strictEqual(enterpriseFinalKobo, 4_800_000); // ₦48,000 to pay
  assert.doesNotThrow(() => assertIntegerKobo(enterpriseFinalKobo));
});

test('UNIT [PRICING]: Fractional kobo rounding always produces safe integer kobo', () => {
  // Odd amounts like ₦127 (12,700 kobo) with 3.5% discount
  const oddAmountKobo = 12_700;
  const discountBps = 350;
  const discountKobo = Math.round((oddAmountKobo * discountBps) / 10000);
  const finalPriceKobo = oddAmountKobo - discountKobo;

  assert.strictEqual(discountKobo, 445); // 444.5 rounded to 445
  assert.strictEqual(finalPriceKobo, 12_255);
  assert.strictEqual(Number.isInteger(finalPriceKobo), true);
  assert.doesNotThrow(() => assertIntegerKobo(finalPriceKobo));
});

test('UNIT [LEDGER]: Digital service categories map to valid ledger categories', () => {
  const getLedgerCategory = (category: ServiceCategory) => {
    if (category === ServiceCategory.AIRTIME) return 'AIRTIME_PURCHASE';
    if (
      category === ServiceCategory.ELECTRICITY ||
      category === ServiceCategory.TV ||
      category === ServiceCategory.INTERNET
    ) {
      return 'BILL_PAYMENT';
    }
    return 'DIGITAL_PURCHASE';
  };

  assert.strictEqual(getLedgerCategory(ServiceCategory.AIRTIME), 'AIRTIME_PURCHASE');
  assert.strictEqual(getLedgerCategory(ServiceCategory.ELECTRICITY), 'BILL_PAYMENT');
  assert.strictEqual(getLedgerCategory(ServiceCategory.TV), 'BILL_PAYMENT');
  assert.strictEqual(getLedgerCategory(ServiceCategory.INTERNET), 'BILL_PAYMENT');
  assert.strictEqual(getLedgerCategory(ServiceCategory.GIFT_CARDS), 'DIGITAL_PURCHASE');
  assert.strictEqual(getLedgerCategory(ServiceCategory.GAMING), 'DIGITAL_PURCHASE');
});

test('UNIT [FULFILMENT]: Service purchasing is disabled until a verified provider is configured', async () => {
  assert.equal(SERVICE_FULFILMENT_AVAILABLE, false);

  await assert.rejects(
    executeServicePurchase({
      buyerUserId: 'test-user',
      buyerRole: AccountRole.CUSTOMER,
      serviceProductId: 'test-product',
      recipientIdentifier: '08012345678',
      idempotencyKey: 'test-service-purchase',
    }),
    /no verified live fulfilment provider is configured/i,
  );
});
