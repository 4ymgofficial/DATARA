/**
 * Phase 05 Multi-Supplier VTU Integration, Smart Routing & Supplier Management Tests
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptCredential, decryptCredential } from '../src/services/fulfilment/encryption';
import { getSupplierAdapter } from '../src/services/fulfilment/registry';
import { evaluateProductMatch } from '../src/services/fulfilment/mapping';
import { selectOptimalSupplier } from '../src/services/fulfilment/router';
import { NetworkCode } from '../src/types/domain';

test('AES-256-GCM credential encryption and decryption round-trip successfully', () => {
  const secretKey = 'abs_live_secret_token_1234567890abcdef';
  const encrypted = encryptCredential(secretKey);
  assert.notEqual(encrypted.ciphertext, secretKey);
  assert.ok(encrypted.iv);
  assert.ok(encrypted.tag);
  assert.ok(encrypted.fingerprint);

  const decrypted = decryptCredential(encrypted);
  assert.equal(decrypted, secretKey);
});

test('Supplier adapters correctly instantiate and report meta information', () => {
  const absAdapter = getSupplierAdapter('ABS_VENDOR', { apiKey: 'test-key-abs' });
  assert.equal(absAdapter.meta.code, 'ABS_VENDOR');
  assert.equal(absAdapter.meta.sandboxAvailable, true);
  assert.ok(absAdapter.meta.supportedNetworks.includes(NetworkCode.MTN));

  const meleAdapter = getSupplierAdapter('MELE_DATA');
  assert.equal(meleAdapter.meta.code, 'MELE_DATA');

  const vtuAdapter = getSupplierAdapter('VTUGATE');
  assert.equal(vtuAdapter.meta.code, 'VTUGATE');
});

test('Product matching evaluation scores confidence and flags warnings', () => {
  const localBundles = [
    {
      id: 'bundle-1',
      networkId: 'net-1',
      sku: 'MTN-SME-1GB',
      name: 'MTN 1GB SME',
      category: 'SME',
      allowanceMb: 1024,
      validityDays: 30,
      validityLabel: '30 Days',
      description: null,
      isActive: true,
      isArchived: false,
      isFeatured: false,
      displayOrder: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  const exactMatch = evaluateProductMatch(
    { network: NetworkCode.MTN, allowanceMb: 1024, validityDays: 30, productName: 'MTN 1GB' },
    localBundles,
  );
  assert.equal(exactMatch?.confidenceScoreBps, 9800);
  assert.equal(exactMatch?.bundleSku, 'MTN-SME-1GB');
  assert.equal(exactMatch?.matchWarnings.length, 0);

  const validityMismatch = evaluateProductMatch(
    { network: NetworkCode.MTN, allowanceMb: 1024, validityDays: 7, productName: 'MTN 1GB 7D' },
    localBundles,
  );
  assert.equal(validityMismatch?.confidenceScoreBps, 7500);
  assert.ok(validityMismatch?.matchWarnings.length ?? 0 > 0);
});
