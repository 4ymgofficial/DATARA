/**
 * Catalogue Module (Phase 01 Preview Catalogue)
 *
 * Illustrative bundle definitions for UI layout validation.
 * Final live prices and supplier mappings are controlled by Admin PriceBooks in Phase 02+.
 */

import { BundleCategory, NetworkCode, type KoboAmount } from '@/types/domain';

export interface PreviewBundleOffer {
  readonly id: string;
  readonly sku: string;
  readonly network: NetworkCode;
  readonly name: string;
  readonly category: BundleCategory;
  readonly allowanceMb: number;
  readonly validityDays: number;
  readonly retailPriceKobo: KoboAmount;
  readonly resellerPriceKobo: KoboAmount;
  readonly isActive: boolean;
}

export const PREVIEW_DATA_BUNDLES: readonly PreviewBundleOffer[] = [
  {
    id: 'bnd-mtn-1gb-sme',
    sku: 'MTN-SME-1GB-30D',
    network: NetworkCode.MTN,
    name: 'MTN 1GB SME Monthly',
    category: BundleCategory.SME,
    allowanceMb: 1024,
    validityDays: 30,
    retailPriceKobo: 32000,
    resellerPriceKobo: 28500,
    isActive: true,
  },
  {
    id: 'bnd-mtn-2gb-sme',
    sku: 'MTN-SME-2GB-30D',
    network: NetworkCode.MTN,
    name: 'MTN 2GB SME Monthly',
    category: BundleCategory.SME,
    allowanceMb: 2048,
    validityDays: 30,
    retailPriceKobo: 62000,
    resellerPriceKobo: 56000,
    isActive: true,
  },
  {
    id: 'bnd-mtn-5gb-cg',
    sku: 'MTN-CG-5GB-30D',
    network: NetworkCode.MTN,
    name: 'MTN 5GB Corporate Gifting',
    category: BundleCategory.CORPORATE_GIFTING,
    allowanceMb: 5120,
    validityDays: 30,
    retailPriceKobo: 145000,
    resellerPriceKobo: 132000,
    isActive: true,
  },
  {
    id: 'bnd-airtel-2gb-cg',
    sku: 'AIR-CG-2GB-30D',
    network: NetworkCode.AIRTEL,
    name: 'Airtel 2GB Corporate Data',
    category: BundleCategory.CORPORATE_GIFTING,
    allowanceMb: 2048,
    validityDays: 30,
    retailPriceKobo: 64000,
    resellerPriceKobo: 58000,
    isActive: true,
  },
  {
    id: 'bnd-airtel-5gb-cg',
    sku: 'AIR-CG-5GB-30D',
    network: NetworkCode.AIRTEL,
    name: 'Airtel 5GB Corporate Data',
    category: BundleCategory.CORPORATE_GIFTING,
    allowanceMb: 5120,
    validityDays: 30,
    retailPriceKobo: 150000,
    resellerPriceKobo: 138000,
    isActive: true,
  },
  {
    id: 'bnd-glo-3gb-cg',
    sku: 'GLO-CG-3GB-30D',
    network: NetworkCode.GLO,
    name: 'Glo 3GB Corporate Gifting',
    category: BundleCategory.CORPORATE_GIFTING,
    allowanceMb: 3072,
    validityDays: 30,
    retailPriceKobo: 78000,
    resellerPriceKobo: 71000,
    isActive: true,
  },
  {
    id: 'bnd-9mobile-2gb-cg',
    sku: '9MOB-CG-2GB-30D',
    network: NetworkCode.NINE_MOBILE,
    name: '9mobile 2GB Corporate Data',
    category: BundleCategory.CORPORATE_GIFTING,
    allowanceMb: 2048,
    validityDays: 30,
    retailPriceKobo: 48000,
    resellerPriceKobo: 43000,
    isActive: true,
  },
];
