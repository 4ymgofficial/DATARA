/**
 * DATARA Phase 07: Meter & Smartcard Verification Service
 *
 * Implements standard format validation and provider verification queries for
 * Electricity DisCos and Cable TV decoders with sandbox simulation and strict
 * live safety guards.
 */

import { ApplicationError } from '@/lib/security/errors';
import { isLiveFulfilmentMode } from '@/services/purchase/purchase-service';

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
  const normalizedMeter = validateMeterNumberFormat(params.meterNumber);
  const liveMode = isLiveFulfilmentMode();

  if (liveMode) {
    // In live mode, verify with live aggregator or throw if not configured
    throw new ApplicationError(
      'CONFLICT',
      `Live meter verification for ${params.providerCode} requires active upstream aggregator API credentials.`,
      409,
    );
  }

  // Deterministic Sandbox Simulation for testing
  const lastDigits = parseInt(normalizedMeter.slice(-3), 10);
  const names = [
    'ALHAJI MUSA IBRAHIM',
    'CHIEF EMEKA OKONKWO',
    'MRS. FOLASHADE ADEBAYO',
    'DR. EMMANUEL DANJUMA',
    'ENGR. CHINELO NWACHUKWU',
  ];
  const addresses = [
    '14 ADENIRAN OGUNSANYA ST, SURULERE, LAGOS',
    '22 AHMADU BELLO WAY, GARKI, ABUJA',
    '7 NEW MARKET ROAD, ONITSHA, ANAMBRA',
    '45 RING ROAD, IBADAN, OYO STATE',
    '12 ABA ROAD, PORT HARCOURT, RIVERS',
  ];

  const assignedName = names[lastDigits % names.length]!;
  const assignedAddress = addresses[lastDigits % addresses.length]!;

  return {
    valid: true,
    providerCode: params.providerCode,
    meterNumber: normalizedMeter,
    meterType: params.meterType,
    customerName: assignedName,
    customerAddress: assignedAddress,
    minimumAmountKobo: 1_000_00, // ₦1,000 minimum
    isSandboxSimulation: true,
    message: `[Sandbox] Verified customer ${assignedName} on ${params.providerCode} (${params.meterType}).`,
  };
}

export async function verifyTvDecoder(params: {
  providerCode: string;
  smartcardNumber: string;
}): Promise<SmartcardVerificationResult> {
  const normalizedCard = validateSmartcardNumberFormat(params.smartcardNumber);
  const liveMode = isLiveFulfilmentMode();

  if (liveMode) {
    throw new ApplicationError(
      'CONFLICT',
      `Live smartcard verification for ${params.providerCode} requires active upstream aggregator API credentials.`,
      409,
    );
  }

  const lastDigits = parseInt(normalizedCard.slice(-3), 10);
  const names = [
    'CHINWE EZE',
    'BABATUNDE OGUNLESI',
    'USMAN ABUBAKAR',
    'NGOZI OKAFOR',
    'SEGUN OLAWOYIN',
  ];
  const bouquets: Record<string, string[]> = {
    DSTV: ['DStv Yanga', 'DStv Confam', 'DStv Compact', 'DStv Premium'],
    GOTV: ['GOtv Jolli', 'GOtv Max', 'GOtv Supa', 'GOtv Smallie'],
    STARTIMES: ['StarTimes Basic', 'StarTimes Classic', 'StarTimes Super'],
  };

  const providerBouquets = bouquets[params.providerCode] ?? ['Standard Package'];
  const assignedName = names[lastDigits % names.length]!;
  const assignedBouquet = providerBouquets[lastDigits % providerBouquets.length]!;

  return {
    valid: true,
    providerCode: params.providerCode,
    smartcardNumber: normalizedCard,
    customerName: assignedName,
    currentBouquet: assignedBouquet,
    dueDate: new Date(Date.now() + 15 * 86400 * 1000).toISOString().split('T')[0]!,
    isSandboxSimulation: true,
    message: `[Sandbox] Verified customer ${assignedName} on ${params.providerCode} (${assignedBouquet}).`,
  };
}
