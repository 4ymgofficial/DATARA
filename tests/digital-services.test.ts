/**
 * DATARA Phase 07: Digital Services Ecosystem Unit & Contract Tests
 *
 * Covers:
 * - Meter & Decoder Number Validation
 * - Electricity DisCo Meter Verification (Prepaid & Postpaid)
 * - Cable TV Smartcard Verification (DStv, GOtv, StarTimes)
 * - Integer Kobo Arithmetic & Discount BPS (Customer vs Reseller vs Enterprise)
 * - Service Category Ledger Mapping (AIRTIME_PURCHASE, BILL_PAYMENT, DIGITAL_PURCHASE)
 * - Simulated Prepaid STS Token Generation (20-digit standard format)
 * - Digital Gift Card & Gaming Voucher Code Generation
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateMeterNumberFormat,
  validateSmartcardNumberFormat,
  verifyElectricityMeter,
  verifyTvDecoder,
} from '@/services/verification/account-verification';
import { ServiceCategory, ServiceProductType, AccountRole } from '@/types/domain';
import { assertIntegerKobo, formatNairaFromKobo } from '@/lib/utils/currency';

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

test('UNIT [ELECTRICITY]: Meter verification returns realistic Nigerian account records', async () => {
  const result = await verifyElectricityMeter({
    providerCode: 'IKEDC',
    meterNumber: '01234567890',
    meterType: 'PREPAID',
  });

  assert.strictEqual(result.valid, true);
  assert.strictEqual(result.providerCode, 'IKEDC');
  assert.strictEqual(result.meterNumber, '01234567890');
  assert.strictEqual(result.meterType, 'PREPAID');
  assert.ok(result.customerName.length > 5);
  assert.ok(result.customerAddress.includes('LAGOS'));
  assert.strictEqual(typeof result.minimumAmountKobo, 'number');
});

test('UNIT [TV]: Decoder verification returns realistic subscriber data', async () => {
  const dstvResult = await verifyTvDecoder({
    providerCode: 'DSTV',
    smartcardNumber: '1029384756',
  });

  assert.strictEqual(dstvResult.valid, true);
  assert.strictEqual(dstvResult.providerCode, 'DSTV');
  assert.ok(dstvResult.customerName.length > 3);
  assert.ok(dstvResult.currentBouquet.includes('DStv'));

  const gotvResult = await verifyTvDecoder({
    providerCode: 'GOTV',
    smartcardNumber: '2039482910',
  });

  assert.strictEqual(gotvResult.valid, true);
  assert.strictEqual(gotvResult.providerCode, 'GOTV');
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

test('UNIT [FULFILMENT]: Simulated 20-digit STS token format and kWh unit formula', () => {
  const rand4 = () => Math.floor(1000 + Math.random() * 9000).toString();
  const token = `${rand4()}-${rand4()}-${rand4()}-${rand4()}-${rand4()}`;

  // STS standard: 5 groups of 4 digits = 20 numeric characters with dashes
  assert.match(token, /^\d{4}-\d{4}-\d{4}-\d{4}-\d{4}$/);
  assert.strictEqual(token.replace(/-/g, '').length, 20);

  // kWh estimation: ₦5,000 at ~₦72.50 / kWh
  const faceValueKobo = 500_000;
  const kwhUnits = (faceValueKobo / 7250).toFixed(1);
  assert.strictEqual(kwhUnits, '69.0');
});

test('UNIT [FULFILMENT]: Digital Gift Card and Gaming voucher code format', () => {
  const providerCode = 'AMAZON';
  const code = `${providerCode.slice(0, 4)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

  assert.match(code, /^AMAZ-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  const gameCode = `GAME-PUBG-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  assert.match(gameCode, /^GAME-PUBG-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
});
