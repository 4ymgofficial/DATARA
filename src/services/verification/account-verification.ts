/**
 * DATARA Phase 07: Meter & Smartcard Verification Service
 *
 * Implements standard format validation and provider verification queries for
 * Electricity DisCos and Cable TV decoders with sandbox simulation and strict
 * live safety guards.
 */

import { ApplicationError } from '@/lib/security/errors';
import { SERVICE_VERIFICATION_UNAVAILABLE_MESSAGE } from '@/services/fulfilment/service-capabilities';

export interface MeterVerificationResult {
  readonly valid: boolean;
  readonly providerCode: string;
  readonly meterNumber: string;
  readonly meterType: 'PREPAID' | 'POSTPAID';
  readonly customerName: string;
  readonly customerAddress: string;
  readonly minimumAmountKobo: number;
  readonly isSandboxSimulation: boolean;
  readonly message?: string;
}

export interface SmartcardVerificationResult {
  readonly valid: boolean;
  readonly providerCode: string;
  readonly smartcardNumber: string;
  readonly customerName: string;
  readonly currentBouquet: string;
  readonly dueDate: string | null;
  readonly isSandboxSimulation: boolean;
  readonly message?: string;
}

/**
 * Validates Nigerian electricity meter number format:
 * Typically 11 or 13 digits depending on DisCo.
 */
export function validateMeterNumberFormat(meterNumber: string): string {
  const cleaned = meterNumber.replace(/[\s-]/g, '');
  if (!/^\d{11,13}$/.test(cleaned)) {
    throw new ApplicationError(
      'VALIDATION_ERROR',
      'Invalid meter number. Nigerian electricity meters must be 11 to 13 digits.',
      400,
    );
  }
  return cleaned;
}

/**
 * Validates Nigerian Cable TV smartcard / IUC number:
 * Typically 10 to 11 digits (e.g. DStv/GOtv 10-11 digits).
 */
export function validateSmartcardNumberFormat(smartcardNumber: string): string {
  const cleaned = smartcardNumber.replace(/[\s-]/g, '');
  if (!/^\d{10,12}$/.test(cleaned)) {
    throw new ApplicationError(
      'VALIDATION_ERROR',
      'Invalid decoder / smartcard number. Must be 10 to 12 digits.',
      400,
    );
  }
  return cleaned;
}

export async function verifyElectricityMeter(params: {
  providerCode: string;
  meterNumber: string;
  meterType: 'PREPAID' | 'POSTPAID';
}): Promise<MeterVerificationResult> {
  validateMeterNumberFormat(params.meterNumber);
  throw new ApplicationError('CONFLICT', SERVICE_VERIFICATION_UNAVAILABLE_MESSAGE, 409);
}

export async function verifyTvDecoder(params: {
  providerCode: string;
  smartcardNumber: string;
}): Promise<SmartcardVerificationResult> {
  validateSmartcardNumberFormat(params.smartcardNumber);
  throw new ApplicationError('CONFLICT', SERVICE_VERIFICATION_UNAVAILABLE_MESSAGE, 409);
}
