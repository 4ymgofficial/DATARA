/**
 * Currency & Nigerian Localization Utilities
 *
 * All monetary arithmetic operates strictly on integer kobo (1 NGN = 100 kobo)
 * to eliminate floating-point precision drift in financial ledgers.
 */

import { brandConfig } from '@/config/brand';
import type { KoboAmount } from '@/types/domain';

export function assertIntegerKobo(amountKobo: number): asserts amountKobo is KoboAmount {
  if (!Number.isSafeInteger(amountKobo)) {
    throw new RangeError(`Expected integer kobo amount, received: ${amountKobo}`);
  }
}

export function nairaToKobo(nairaAmount: number): KoboAmount {
  if (!Number.isFinite(nairaAmount)) {
    throw new RangeError(`Invalid Naira amount: ${nairaAmount}`);
  }
  return Math.round(nairaAmount * brandConfig.currency.subunitsPerUnit);
}

/**
 * Parses a decimal NGN string (e.g. "1500.50" or "2500") directly into integer kobo
 * using string splitting so IEEE-754 floating-point arithmetic is never involved.
 */
export function parseNairaInputToKobo(rawInput: string): KoboAmount {
  const cleaned = rawInput.replace(/,/g, '').trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) {
    throw new RangeError(`Invalid NGN monetary string: "${rawInput}"`);
  }
  const wholeNaira = Number(match[1]);
  const paddedKobo = (match[2] ?? '').padEnd(2, '0');
  const fractionalKobo = Number(paddedKobo);
  const totalKobo = wholeNaira * 100 + fractionalKobo;
  assertIntegerKobo(totalKobo);
  return totalKobo;
}

export function koboToNaira(amountKobo: KoboAmount): number {
  assertIntegerKobo(amountKobo);
  return amountKobo / brandConfig.currency.subunitsPerUnit;
}

export function formatNairaFromKobo(
  amountKobo: KoboAmount,
  options: { showFraction?: boolean } = {},
): string {
  assertIntegerKobo(amountKobo);
  const { showFraction = true } = options;
  const naira = amountKobo / brandConfig.currency.subunitsPerUnit;
  const formatted = new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: showFraction ? 2 : 0,
    maximumFractionDigits: showFraction ? 2 : 0,
  }).format(naira);
  return `${brandConfig.currency.symbol}${formatted}`;
}

export function formatDataAllowance(allowanceMb: number): string {
  if (allowanceMb >= 1024) {
    const gb = allowanceMb / 1024;
    return Number.isInteger(gb) ? `${gb} GB` : `${gb.toFixed(1)} GB`;
  }
  return `${allowanceMb} MB`;
}

export function formatDateWAT(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat('en-NG', {
    timeZone: brandConfig.country.timezone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
