/**
 * DATARA Phase 07: Unified Multi-Service Catalogue Service
 *
 * Normalizes Airtime, Electricity, Cable TV, Internet, Gift Cards, and Gaming products
 * into an integer-kobo, server-authoritative service architecture.
 */

import { and, asc, eq, ilike, or } from 'drizzle-orm';
import { getDb } from '@/services/database/client';
import {
  serviceProducts,
  serviceProviders,
} from '@/services/database/schema';
import { ApplicationError } from '@/lib/security/errors';
import { assertIntegerKobo } from '@/lib/utils/currency';
import {
  AccountRole,
  type ResellerTierCode,
  ServiceCategory,
  ServiceProductType,
} from '@/types/domain';

export interface ServiceProviderDTO {
  readonly id: string;
  readonly category: ServiceCategory;
  readonly code: string;
  readonly name: string;
  readonly shortName: string;
  readonly slug: string;
  readonly logoRef: string | null;
  readonly brandColorHex: string;
  readonly isActive: boolean;
  readonly isInMaintenance: boolean;
  readonly maintenanceMessage: string | null;
  readonly sortOrder: number;
}

export interface ServiceProductDTO {
  readonly id: string;
  readonly category: ServiceCategory;
  readonly providerId: string;
  readonly providerCode: string;
  readonly providerName: string;
  readonly sku: string;
  readonly name: string;
  readonly description: string | null;
  readonly productType: ServiceProductType;
  readonly minAmountKobo: number;
  readonly maxAmountKobo: number;
  readonly fixedPriceKobo: number;
  readonly customerDiscountPercentBps: number;
  readonly resellerDiscountPercentBps: number;
  readonly feeKobo: number;
  readonly inputRequirements: {
    readonly requiresPhone?: boolean;
    readonly requiresMeter?: boolean;
    readonly meterTypes?: readonly ('PREPAID' | 'POSTPAID')[];
    readonly requiresSmartcard?: boolean;
    readonly requiresEmail?: boolean;
    readonly customerValidationSupported?: boolean;
  };
  readonly isActive: boolean;
  readonly isFeatured: boolean;
  readonly displayOrder: number;
}

export interface ServicePriceQuote {
  readonly productId: string;
  readonly sku: string;
  readonly category: ServiceCategory;
  readonly providerCode: string;
  readonly productName: string;
  readonly faceValueKobo: number;
  readonly discountKobo: number;
  readonly feeKobo: number;
  readonly finalPriceKobo: number;
  readonly discountPercentBps: number;
  readonly isPurchasable: boolean;
  readonly rejectionReason?: string;
}

const DEFAULT_PROVIDERS = [
  // 1. Airtime MNOs
  { category: ServiceCategory.AIRTIME, code: 'MTN', name: 'MTN Nigeria', shortName: 'MTN', slug: 'mtn', brandColorHex: '#FFCC00', sortOrder: 1 },
  { category: ServiceCategory.AIRTIME, code: 'AIRTEL', name: 'Airtel Nigeria', shortName: 'Airtel', slug: 'airtel', brandColorHex: '#ED1C24', sortOrder: 2 },
  { category: ServiceCategory.AIRTIME, code: 'GLO', name: 'Globacom', shortName: 'Glo', slug: 'glo', brandColorHex: '#008751', sortOrder: 3 },
  { category: ServiceCategory.AIRTIME, code: '9MOBILE', name: '9mobile', shortName: '9mobile', slug: '9mobile', brandColorHex: '#00693E', sortOrder: 4 },

  // 2. Electricity DisCos
  { category: ServiceCategory.ELECTRICITY, code: 'IKEDC', name: 'Ikeja Electric (IKEDC)', shortName: 'Ikeja', slug: 'ikedc', brandColorHex: '#C8102E', sortOrder: 1 },
  { category: ServiceCategory.ELECTRICITY, code: 'EKEDC', name: 'Eko Electricity (EKEDC)', shortName: 'Eko', slug: 'ekedc', brandColorHex: '#003366', sortOrder: 2 },
  { category: ServiceCategory.ELECTRICITY, code: 'AEDC', name: 'Abuja Electricity (AEDC)', shortName: 'Abuja', slug: 'aedc', brandColorHex: '#16A34A', sortOrder: 3 },
  { category: ServiceCategory.ELECTRICITY, code: 'IBEDC', name: 'Ibadan Electricity (IBEDC)', shortName: 'Ibadan', slug: 'ibedc', brandColorHex: '#EA580C', sortOrder: 4 },
  { category: ServiceCategory.ELECTRICITY, code: 'PHED', name: 'Port Harcourt Electric (PHED)', shortName: 'PHED', slug: 'phed', brandColorHex: '#2563EB', sortOrder: 5 },
  { category: ServiceCategory.ELECTRICITY, code: 'EEDC', name: 'Enugu Electricity (EEDC)', shortName: 'Enugu', slug: 'eedc', brandColorHex: '#9333EA', sortOrder: 6 },
  { category: ServiceCategory.ELECTRICITY, code: 'KEDCO', name: 'Kano Electricity (KEDCO)', shortName: 'Kano', slug: 'kedco', brandColorHex: '#D97706', sortOrder: 7 },
  { category: ServiceCategory.ELECTRICITY, code: 'JED', name: 'Jos Electricity (JED)', shortName: 'Jos', slug: 'jed', brandColorHex: '#0891B2', sortOrder: 8 },

  // 3. Cable TV Providers
  { category: ServiceCategory.TV, code: 'DSTV', name: 'DStv MultiChoice', shortName: 'DStv', slug: 'dstv', brandColorHex: '#0082C8', sortOrder: 1 },
  { category: ServiceCategory.TV, code: 'GOTV', name: 'GOtv MultiChoice', shortName: 'GOtv', slug: 'gotv', brandColorHex: '#84BD00', sortOrder: 2 },
  { category: ServiceCategory.TV, code: 'STARTIMES', name: 'StarTimes Media', shortName: 'StarTimes', slug: 'startimes', brandColorHex: '#E30613', sortOrder: 3 },

  // 4. Internet Providers
  { category: ServiceCategory.INTERNET, code: 'SMILE', name: 'Smile Communications', shortName: 'Smile', slug: 'smile', brandColorHex: '#E10600', sortOrder: 1 },
  { category: ServiceCategory.INTERNET, code: 'SPECTRANET', name: 'Spectranet 4G LTE', shortName: 'Spectranet', slug: 'spectranet', brandColorHex: '#002B49', sortOrder: 2 },
  { category: ServiceCategory.INTERNET, code: 'SWIFT', name: 'Swift Networks', shortName: 'Swift', slug: 'swift', brandColorHex: '#D9232D', sortOrder: 3 },

  // 5. Digital Gift Cards
  { category: ServiceCategory.GIFT_CARDS, code: 'AMAZON', name: 'Amazon Digital Voucher', shortName: 'Amazon', slug: 'amazon', brandColorHex: '#FF9900', sortOrder: 1 },
  { category: ServiceCategory.GIFT_CARDS, code: 'APPLE', name: 'Apple / iTunes Gift Card', shortName: 'Apple', slug: 'apple', brandColorHex: '#000000', sortOrder: 2 },
  { category: ServiceCategory.GIFT_CARDS, code: 'STEAM', name: 'Steam Wallet Card', shortName: 'Steam', slug: 'steam', brandColorHex: '#171A21', sortOrder: 3 },
  { category: ServiceCategory.GIFT_CARDS, code: 'GOOGLE_PLAY', name: 'Google Play Gift Card', shortName: 'Google Play', slug: 'google-play', brandColorHex: '#01875F', sortOrder: 4 },
  { category: ServiceCategory.GIFT_CARDS, code: 'RAZER_GOLD', name: 'Razer Gold Pin', shortName: 'Razer Gold', slug: 'razer-gold', brandColorHex: '#00FF00', sortOrder: 5 },

  // 6. Gaming Top-Ups & Vouchers
  { category: ServiceCategory.GAMING, code: 'PLAYSTATION', name: 'PlayStation Network (PSN)', shortName: 'PlayStation', slug: 'playstation', brandColorHex: '#003791', sortOrder: 1 },
  { category: ServiceCategory.GAMING, code: 'XBOX', name: 'Xbox Live & Game Pass', shortName: 'Xbox', slug: 'xbox', brandColorHex: '#107C10', sortOrder: 2 },
  { category: ServiceCategory.GAMING, code: 'PUBG', name: 'PUBG Mobile Unknown Cash (UC)', shortName: 'PUBG', slug: 'pubg', brandColorHex: '#F2A900', sortOrder: 3 },
  { category: ServiceCategory.GAMING, code: 'FREE_FIRE', name: 'Garena Free Fire Diamonds', shortName: 'Free Fire', slug: 'free-fire', brandColorHex: '#E65C00', sortOrder: 4 },
] as const;

export async function ensureCoreServicesCatalogue(): Promise<void> {
  const db = getDb();

  // 1. Upsert Providers
  for (const prov of DEFAULT_PROVIDERS) {
    await db
      .insert(serviceProviders)
      .values({
        category: prov.category,
        code: prov.code,
        name: prov.name,
        shortName: prov.shortName,
        slug: prov.slug,
        brandColorHex: prov.brandColorHex,
        sortOrder: prov.sortOrder,
        isActive: true,
      })
      .onConflictDoNothing({ target: serviceProviders.code });
  }

  // Fetch all inserted providers for foreign-key mapping
  const allProviders = await db.select().from(serviceProviders);
  const provMap = new Map(allProviders.map((p) => [p.code, p]));

  // 2. Define Default Products
  const productsToSeed = [
    // --- AIRTIME VTU (Flexible Amount with Discounts) ---
    {
      category: ServiceCategory.AIRTIME,
      providerCode: 'MTN',
      sku: 'AIRTIME-MTN-VTU',
      name: 'MTN Airtime VTU',
      description: 'Instant recharge to any MTN Nigeria mobile line with 2% discount.',
      productType: ServiceProductType.FLEXIBLE_AMOUNT,
      minAmountKobo: 50_00, // ₦50
      maxAmountKobo: 500_000_00, // ₦500,000
      fixedPriceKobo: 0,
      customerDiscountPercentBps: 200, // 2.0%
      resellerDiscountPercentBps: 350, // 3.5%
      feeKobo: 0,
      inputRequirements: { requiresPhone: true },
      isFeatured: true,
      displayOrder: 1,
    },
    {
      category: ServiceCategory.AIRTIME,
      providerCode: 'AIRTEL',
      sku: 'AIRTIME-AIRTEL-VTU',
      name: 'Airtel Airtime VTU',
      description: 'Instant recharge to any Airtel Nigeria mobile line with 2% discount.',
      productType: ServiceProductType.FLEXIBLE_AMOUNT,
      minAmountKobo: 50_00,
      maxAmountKobo: 500_000_00,
      fixedPriceKobo: 0,
      customerDiscountPercentBps: 200,
      resellerDiscountPercentBps: 350,
      feeKobo: 0,
      inputRequirements: { requiresPhone: true },
      isFeatured: true,
      displayOrder: 2,
    },
    {
      category: ServiceCategory.AIRTIME,
      providerCode: 'GLO',
      sku: 'AIRTIME-GLO-VTU',
      name: 'Glo Airtime VTU',
      description: 'Instant recharge to any Globacom mobile line with 2% discount.',
      productType: ServiceProductType.FLEXIBLE_AMOUNT,
      minAmountKobo: 50_00,
      maxAmountKobo: 500_000_00,
      fixedPriceKobo: 0,
      customerDiscountPercentBps: 200,
      resellerDiscountPercentBps: 400,
      feeKobo: 0,
      inputRequirements: { requiresPhone: true },
      isFeatured: true,
      displayOrder: 3,
    },
    {
      category: ServiceCategory.AIRTIME,
      providerCode: '9MOBILE',
      sku: 'AIRTIME-9MOBILE-VTU',
      name: '9mobile Airtime VTU',
      description: 'Instant recharge to any 9mobile line with 2% discount.',
      productType: ServiceProductType.FLEXIBLE_AMOUNT,
      minAmountKobo: 50_00,
      maxAmountKobo: 500_000_00,
      fixedPriceKobo: 0,
      customerDiscountPercentBps: 200,
      resellerDiscountPercentBps: 400,
      feeKobo: 0,
      inputRequirements: { requiresPhone: true },
      isFeatured: false,
      displayOrder: 4,
    },

    // --- ELECTRICITY BILL PAYMENTS ---
    {
      category: ServiceCategory.ELECTRICITY,
      providerCode: 'IKEDC',
      sku: 'ELEC-IKEDC-PREPAID',
      name: 'Ikeja Electric Prepaid Token',
      description: 'Generates an instant 20-digit prepaid meter token for Ikeja Electric.',
      productType: ServiceProductType.FLEXIBLE_AMOUNT,
      minAmountKobo: 1_000_00, // ₦1,000
      maxAmountKobo: 100_000_00, // ₦100,000
      fixedPriceKobo: 0,
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 100, // 1%
      feeKobo: 0,
      inputRequirements: {
        requiresMeter: true,
        meterTypes: ['PREPAID'],
        requiresPhone: true,
        customerValidationSupported: true,
      },
      isFeatured: true,
      displayOrder: 1,
    },
    {
      category: ServiceCategory.ELECTRICITY,
      providerCode: 'IKEDC',
      sku: 'ELEC-IKEDC-POSTPAID',
      name: 'Ikeja Electric Postpaid Bill',
      description: 'Pay postpaid electricity bill for Ikeja Electric with instant receipt.',
      productType: ServiceProductType.FLEXIBLE_AMOUNT,
      minAmountKobo: 1_000_00,
      maxAmountKobo: 200_000_00,
      fixedPriceKobo: 0,
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 100,
      feeKobo: 0,
      inputRequirements: {
        requiresMeter: true,
        meterTypes: ['POSTPAID'],
        requiresPhone: true,
        customerValidationSupported: true,
      },
      isFeatured: false,
      displayOrder: 2,
    },
    {
      category: ServiceCategory.ELECTRICITY,
      providerCode: 'EKEDC',
      sku: 'ELEC-EKEDC-PREPAID',
      name: 'Eko Electricity Prepaid Token',
      description: 'Generates an instant 20-digit prepaid meter token for Eko Electricity.',
      productType: ServiceProductType.FLEXIBLE_AMOUNT,
      minAmountKobo: 1_000_00,
      maxAmountKobo: 100_000_00,
      fixedPriceKobo: 0,
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 100,
      feeKobo: 0,
      inputRequirements: {
        requiresMeter: true,
        meterTypes: ['PREPAID'],
        requiresPhone: true,
        customerValidationSupported: true,
      },
      isFeatured: true,
      displayOrder: 3,
    },
    {
      category: ServiceCategory.ELECTRICITY,
      providerCode: 'AEDC',
      sku: 'ELEC-AEDC-PREPAID',
      name: 'Abuja Electricity Prepaid Token',
      description: 'Instant prepaid electricity token generation for Abuja DisCo.',
      productType: ServiceProductType.FLEXIBLE_AMOUNT,
      minAmountKobo: 1_000_00,
      maxAmountKobo: 100_000_00,
      fixedPriceKobo: 0,
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 100,
      feeKobo: 0,
      inputRequirements: {
        requiresMeter: true,
        meterTypes: ['PREPAID'],
        requiresPhone: true,
        customerValidationSupported: true,
      },
      isFeatured: false,
      displayOrder: 4,
    },

    // --- CABLE TV PACKAGES ---
    // DStv
    {
      category: ServiceCategory.TV,
      providerCode: 'DSTV',
      sku: 'TV-DSTV-YANGA',
      name: 'DStv Yanga Bouquet',
      description: 'Over 85 channels including Africa Magic, local drama, and football.',
      productType: ServiceProductType.PACKAGE_RENEWAL,
      minAmountKobo: 6_000_00,
      maxAmountKobo: 6_000_00,
      fixedPriceKobo: 6_000_00, // ₦6,000
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 150, // 1.5%
      feeKobo: 0,
      inputRequirements: { requiresSmartcard: true, customerValidationSupported: true },
      isFeatured: true,
      displayOrder: 1,
    },
    {
      category: ServiceCategory.TV,
      providerCode: 'DSTV',
      sku: 'TV-DSTV-CONFAM',
      name: 'DStv Confam Bouquet',
      description: 'Over 105 channels including SuperSport Premier League, movies, kids.',
      productType: ServiceProductType.PACKAGE_RENEWAL,
      minAmountKobo: 11_000_00,
      maxAmountKobo: 11_000_00,
      fixedPriceKobo: 11_000_00, // ₦11,000
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 150,
      feeKobo: 0,
      inputRequirements: { requiresSmartcard: true, customerValidationSupported: true },
      isFeatured: false,
      displayOrder: 2,
    },
    {
      category: ServiceCategory.TV,
      providerCode: 'DSTV',
      sku: 'TV-DSTV-COMPACT',
      name: 'DStv Compact Bouquet',
      description: 'Over 130 channels with Premier League, WWE, and blockbuster movies.',
      productType: ServiceProductType.PACKAGE_RENEWAL,
      minAmountKobo: 19_000_00,
      maxAmountKobo: 19_000_00,
      fixedPriceKobo: 19_000_00, // ₦19,000
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 150,
      feeKobo: 0,
      inputRequirements: { requiresSmartcard: true, customerValidationSupported: true },
      isFeatured: true,
      displayOrder: 3,
    },

    // GOtv
    {
      category: ServiceCategory.TV,
      providerCode: 'GOTV',
      sku: 'TV-GOTV-JOLLI',
      name: 'GOtv Jolli Bouquet',
      description: 'Over 65 channels including Africa Magic Family, SuperSport Football.',
      productType: ServiceProductType.PACKAGE_RENEWAL,
      minAmountKobo: 5_800_00,
      maxAmountKobo: 5_800_00,
      fixedPriceKobo: 5_800_00, // ₦5,800
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 150,
      feeKobo: 0,
      inputRequirements: { requiresSmartcard: true, customerValidationSupported: true },
      isFeatured: false,
      displayOrder: 4,
    },
    {
      category: ServiceCategory.TV,
      providerCode: 'GOTV',
      sku: 'TV-GOTV-MAX',
      name: 'GOtv Max Bouquet',
      description: 'Over 75 channels with full La Liga, Serie A, Africa Magic, and music.',
      productType: ServiceProductType.PACKAGE_RENEWAL,
      minAmountKobo: 8_500_00,
      maxAmountKobo: 8_500_00,
      fixedPriceKobo: 8_500_00, // ₦8,500
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 150,
      feeKobo: 0,
      inputRequirements: { requiresSmartcard: true, customerValidationSupported: true },
      isFeatured: true,
      displayOrder: 5,
    },

    // StarTimes
    {
      category: ServiceCategory.TV,
      providerCode: 'STARTIMES',
      sku: 'TV-STARTIMES-BASIC',
      name: 'StarTimes Basic Bouquet',
      description: 'Affordable family entertainment with over 80 digital channels.',
      productType: ServiceProductType.PACKAGE_RENEWAL,
      minAmountKobo: 3_300_00,
      maxAmountKobo: 3_300_00,
      fixedPriceKobo: 3_300_00, // ₦3,300
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 150,
      feeKobo: 0,
      inputRequirements: { requiresSmartcard: true, customerValidationSupported: true },
      isFeatured: false,
      displayOrder: 6,
    },
    {
      category: ServiceCategory.TV,
      providerCode: 'STARTIMES',
      sku: 'TV-STARTIMES-CLASSIC',
      name: 'StarTimes Classic Bouquet',
      description: 'Full sports, Bundesliga, kids, and international movies.',
      productType: ServiceProductType.PACKAGE_RENEWAL,
      minAmountKobo: 5_000_00,
      maxAmountKobo: 5_000_00,
      fixedPriceKobo: 5_000_00, // ₦5,000
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 150,
      feeKobo: 0,
      inputRequirements: { requiresSmartcard: true, customerValidationSupported: true },
      isFeatured: true,
      displayOrder: 7,
    },

    // --- INTERNET BROADBAND ---
    {
      category: ServiceCategory.INTERNET,
      providerCode: 'SMILE',
      sku: 'INET-SMILE-10GB',
      name: 'Smile 10GB Anytime 30-Day',
      description: 'High-speed 4G LTE data for Smile routers and MiFi devices.',
      productType: ServiceProductType.PACKAGE_RENEWAL,
      minAmountKobo: 5_000_00,
      maxAmountKobo: 5_000_00,
      fixedPriceKobo: 5_000_00, // ₦5,000
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 200,
      feeKobo: 0,
      inputRequirements: { requiresPhone: true },
      isFeatured: true,
      displayOrder: 1,
    },
    {
      category: ServiceCategory.INTERNET,
      providerCode: 'SPECTRANET',
      sku: 'INET-SPECTRANET-20GB',
      name: 'Spectranet 20GB Monthly Plan',
      description: 'Fast broadband internet for Spectranet 4G LTE devices.',
      productType: ServiceProductType.PACKAGE_RENEWAL,
      minAmountKobo: 7_500_00,
      maxAmountKobo: 7_500_00,
      fixedPriceKobo: 7_500_00, // ₦7,500
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 200,
      feeKobo: 0,
      inputRequirements: { requiresPhone: true },
      isFeatured: true,
      displayOrder: 2,
    },

    // --- DIGITAL GIFT CARDS ---
    {
      category: ServiceCategory.GIFT_CARDS,
      providerCode: 'AMAZON',
      sku: 'GIFT-AMAZON-10USD',
      name: 'Amazon $10 eGift Card',
      description: 'US store digital redemption code delivered instantly to your receipt and account.',
      productType: ServiceProductType.DIGITAL_VOUCHER,
      minAmountKobo: 15_500_00,
      maxAmountKobo: 15_500_00,
      fixedPriceKobo: 15_500_00, // ₦15,500
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 250,
      feeKobo: 0,
      inputRequirements: { requiresEmail: true },
      isFeatured: true,
      displayOrder: 1,
    },
    {
      category: ServiceCategory.GIFT_CARDS,
      providerCode: 'AMAZON',
      sku: 'GIFT-AMAZON-25USD',
      name: 'Amazon $25 eGift Card',
      description: 'US store digital redemption code delivered instantly to your receipt and account.',
      productType: ServiceProductType.DIGITAL_VOUCHER,
      minAmountKobo: 38_750_00,
      maxAmountKobo: 38_750_00,
      fixedPriceKobo: 38_750_00, // ₦38,750
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 250,
      feeKobo: 0,
      inputRequirements: { requiresEmail: true },
      isFeatured: false,
      displayOrder: 2,
    },
    {
      category: ServiceCategory.GIFT_CARDS,
      providerCode: 'STEAM',
      sku: 'GIFT-STEAM-10USD',
      name: 'Steam Wallet $10 USD Card',
      description: 'Global PC games digital wallet code for Steam community.',
      productType: ServiceProductType.DIGITAL_VOUCHER,
      minAmountKobo: 15_200_00,
      maxAmountKobo: 15_200_00,
      fixedPriceKobo: 15_200_00, // ₦15,200
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 250,
      feeKobo: 0,
      inputRequirements: { requiresEmail: true },
      isFeatured: true,
      displayOrder: 3,
    },
    {
      category: ServiceCategory.GIFT_CARDS,
      providerCode: 'APPLE',
      sku: 'GIFT-APPLE-10USD',
      name: 'Apple Gift Card $10 USD',
      description: 'Valid for App Store, iTunes, Apple Music, and iCloud storage.',
      productType: ServiceProductType.DIGITAL_VOUCHER,
      minAmountKobo: 15_800_00,
      maxAmountKobo: 15_800_00,
      fixedPriceKobo: 15_800_00, // ₦15,800
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 250,
      feeKobo: 0,
      inputRequirements: { requiresEmail: true },
      isFeatured: false,
      displayOrder: 4,
    },

    // --- GAMING VOUCHERS ---
    {
      category: ServiceCategory.GAMING,
      providerCode: 'PLAYSTATION',
      sku: 'GAME-PSN-10USD',
      name: 'PlayStation Store $10 Card',
      description: 'US PSN wallet code for PS5 and PS4 games, DLCs, and subscriptions.',
      productType: ServiceProductType.DIGITAL_VOUCHER,
      minAmountKobo: 15_600_00,
      maxAmountKobo: 15_600_00,
      fixedPriceKobo: 15_600_00, // ₦15,600
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 250,
      feeKobo: 0,
      inputRequirements: { requiresEmail: true },
      isFeatured: true,
      displayOrder: 1,
    },
    {
      category: ServiceCategory.GAMING,
      providerCode: 'PUBG',
      sku: 'GAME-PUBG-325UC',
      name: 'PUBG Mobile 325 Unknown Cash',
      description: 'Direct voucher pin to redeem Unknown Cash in PUBG Mobile.',
      productType: ServiceProductType.DIGITAL_VOUCHER,
      minAmountKobo: 6_800_00,
      maxAmountKobo: 6_800_00,
      fixedPriceKobo: 6_800_00, // ₦6,800
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 250,
      feeKobo: 0,
      inputRequirements: { requiresEmail: true },
      isFeatured: true,
      displayOrder: 2,
    },
    {
      category: ServiceCategory.GAMING,
      providerCode: 'FREE_FIRE',
      sku: 'GAME-FF-310DM',
      name: 'Free Fire 310 Diamonds',
      description: 'Instant redemption voucher code for Garena Free Fire diamonds.',
      productType: ServiceProductType.DIGITAL_VOUCHER,
      minAmountKobo: 3_500_00,
      maxAmountKobo: 3_500_00,
      fixedPriceKobo: 3_500_00, // ₦3,500
      customerDiscountPercentBps: 0,
      resellerDiscountPercentBps: 250,
      feeKobo: 0,
      inputRequirements: { requiresEmail: true },
      isFeatured: false,
      displayOrder: 3,
    },
  ];

  for (const p of productsToSeed) {
    const prov = provMap.get(p.providerCode);
    if (!prov) continue;

    await db
      .insert(serviceProducts)
      .values({
        category: p.category,
        providerId: prov.id,
        sku: p.sku,
        name: p.name,
        description: p.description,
        productType: p.productType,
        minAmountKobo: p.minAmountKobo,
        maxAmountKobo: p.maxAmountKobo,
        fixedPriceKobo: p.fixedPriceKobo,
        customerDiscountPercentBps: p.customerDiscountPercentBps,
        resellerDiscountPercentBps: p.resellerDiscountPercentBps,
        feeKobo: p.feeKobo,
        inputRequirements: p.inputRequirements,
        isActive: true,
        isFeatured: p.isFeatured,
        displayOrder: p.displayOrder,
      })
      .onConflictDoNothing({ target: serviceProducts.sku });
  }
}

export async function listServiceProviders(
  category?: ServiceCategory,
): Promise<readonly ServiceProviderDTO[]> {
  await ensureCoreServicesCatalogue();
  const db = getDb();

  const conditions = [eq(serviceProviders.isActive, true)];
  if (category) {
    conditions.push(eq(serviceProviders.category, category));
  }

  const rows = await db
    .select()
    .from(serviceProviders)
    .where(and(...conditions))
    .orderBy(asc(serviceProviders.sortOrder), asc(serviceProviders.name));

  return rows.map((r) => ({
    id: r.id,
    category: r.category as ServiceCategory,
    code: r.code,
    name: r.name,
    shortName: r.shortName,
    slug: r.slug,
    logoRef: r.logoRef,
    brandColorHex: r.brandColorHex,
    isActive: r.isActive,
    isInMaintenance: r.isInMaintenance,
    maintenanceMessage: r.maintenanceMessage,
    sortOrder: r.sortOrder,
  }));
}

export async function listServiceProducts(filter?: {
  category?: ServiceCategory;
  providerCode?: string;
  search?: string;
}): Promise<readonly ServiceProductDTO[]> {
  await ensureCoreServicesCatalogue();
  const db = getDb();

  const conditions = [
    eq(serviceProducts.isActive, true),
    eq(serviceProviders.isActive, true),
  ];

  if (filter?.category) {
    conditions.push(eq(serviceProducts.category, filter.category));
  }
  if (filter?.providerCode && filter.providerCode !== 'ALL') {
    conditions.push(eq(serviceProviders.code, filter.providerCode));
  }
  if (filter?.search && filter.search.trim().length > 0) {
    const pattern = `%${filter.search.trim()}%`;
    const searchCondition = or(
      ilike(serviceProducts.name, pattern),
      ilike(serviceProducts.sku, pattern),
      ilike(serviceProducts.description, pattern),
    );
    if (searchCondition) conditions.push(searchCondition);
  }

  const rows = await db
    .select({
      id: serviceProducts.id,
      category: serviceProducts.category,
      providerId: serviceProducts.providerId,
      providerCode: serviceProviders.code,
      providerName: serviceProviders.name,
      sku: serviceProducts.sku,
      name: serviceProducts.name,
      description: serviceProducts.description,
      productType: serviceProducts.productType,
      minAmountKobo: serviceProducts.minAmountKobo,
      maxAmountKobo: serviceProducts.maxAmountKobo,
      fixedPriceKobo: serviceProducts.fixedPriceKobo,
      customerDiscountPercentBps: serviceProducts.customerDiscountPercentBps,
      resellerDiscountPercentBps: serviceProducts.resellerDiscountPercentBps,
      feeKobo: serviceProducts.feeKobo,
      inputRequirements: serviceProducts.inputRequirements,
      isActive: serviceProducts.isActive,
      isFeatured: serviceProducts.isFeatured,
      displayOrder: serviceProducts.displayOrder,
    })
    .from(serviceProducts)
    .innerJoin(serviceProviders, eq(serviceProviders.id, serviceProducts.providerId))
    .where(and(...conditions))
    .orderBy(asc(serviceProducts.displayOrder), asc(serviceProducts.name));

  return rows.map((r) => ({
    id: r.id,
    category: r.category as ServiceCategory,
    providerId: r.providerId,
    providerCode: r.providerCode,
    providerName: r.providerName,
    sku: r.sku,
    name: r.name,
    description: r.description,
    productType: r.productType as ServiceProductType,
    minAmountKobo: r.minAmountKobo,
    maxAmountKobo: r.maxAmountKobo,
    fixedPriceKobo: r.fixedPriceKobo,
    customerDiscountPercentBps: r.customerDiscountPercentBps,
    resellerDiscountPercentBps: r.resellerDiscountPercentBps,
    feeKobo: r.feeKobo,
    inputRequirements: r.inputRequirements as ServiceProductDTO['inputRequirements'],
    isActive: r.isActive,
    isFeatured: r.isFeatured,
    displayOrder: r.displayOrder,
  }));
}

export async function calculateServiceProductQuote(params: {
  productId: string;
  rawAmountKobo?: number;
  role: AccountRole;
  resellerTier?: ResellerTierCode | null;
}): Promise<ServicePriceQuote> {
  const db = getDb();
  const [product] = await db
    .select({
      id: serviceProducts.id,
      category: serviceProducts.category,
      sku: serviceProducts.sku,
      name: serviceProducts.name,
      productType: serviceProducts.productType,
      minAmountKobo: serviceProducts.minAmountKobo,
      maxAmountKobo: serviceProducts.maxAmountKobo,
      fixedPriceKobo: serviceProducts.fixedPriceKobo,
      customerDiscountPercentBps: serviceProducts.customerDiscountPercentBps,
      resellerDiscountPercentBps: serviceProducts.resellerDiscountPercentBps,
      feeKobo: serviceProducts.feeKobo,
      isActive: serviceProducts.isActive,
      providerCode: serviceProviders.code,
      providerIsActive: serviceProviders.isActive,
      providerInMaintenance: serviceProviders.isInMaintenance,
      providerMaintenanceMessage: serviceProviders.maintenanceMessage,
    })
    .from(serviceProducts)
    .innerJoin(serviceProviders, eq(serviceProviders.id, serviceProducts.providerId))
    .where(eq(serviceProducts.id, params.productId))
    .limit(1);

  if (!product) {
    throw new ApplicationError('NOT_FOUND', 'Selected service product was not found.', 404);
  }

  if (!product.isActive || !product.providerIsActive || product.providerInMaintenance) {
    return {
      productId: product.id,
      sku: product.sku,
      category: product.category as ServiceCategory,
      providerCode: product.providerCode,
      productName: product.name,
      faceValueKobo: 0,
      discountKobo: 0,
      feeKobo: 0,
      finalPriceKobo: 0,
      discountPercentBps: 0,
      isPurchasable: false,
      rejectionReason:
        product.providerMaintenanceMessage ||
        'This service provider is temporarily undergoing scheduled maintenance.',
    };
  }

  let faceValueKobo: number;
  if (product.productType === ServiceProductType.FLEXIBLE_AMOUNT) {
    if (!params.rawAmountKobo || params.rawAmountKobo <= 0) {
      throw new ApplicationError('VALIDATION_ERROR', 'Amount in kobo is required for flexible services.', 400);
    }
    faceValueKobo = params.rawAmountKobo;
    assertIntegerKobo(faceValueKobo);

    if (faceValueKobo < product.minAmountKobo) {
      return {
        productId: product.id,
        sku: product.sku,
        category: product.category as ServiceCategory,
        providerCode: product.providerCode,
        productName: product.name,
        faceValueKobo,
        discountKobo: 0,
        feeKobo: product.feeKobo,
        finalPriceKobo: faceValueKobo + product.feeKobo,
        discountPercentBps: 0,
        isPurchasable: false,
        rejectionReason: `Minimum amount for this service is ₦${(product.minAmountKobo / 100).toLocaleString()}.`,
      };
    }
    if (product.maxAmountKobo > 0 && faceValueKobo > product.maxAmountKobo) {
      return {
        productId: product.id,
        sku: product.sku,
        category: product.category as ServiceCategory,
        providerCode: product.providerCode,
        productName: product.name,
        faceValueKobo,
        discountKobo: 0,
        feeKobo: product.feeKobo,
        finalPriceKobo: faceValueKobo + product.feeKobo,
        discountPercentBps: 0,
        isPurchasable: false,
        rejectionReason: `Maximum amount for this service is ₦${(product.maxAmountKobo / 100).toLocaleString()}.`,
      };
    }
  } else {
    faceValueKobo = product.fixedPriceKobo;
    assertIntegerKobo(faceValueKobo);
  }

  const isReseller = params.role === AccountRole.RESELLER;
  let discountBps = isReseller
    ? product.resellerDiscountPercentBps
    : product.customerDiscountPercentBps;

  // Extra tier discount for approved Enterprise resellers
  if (isReseller && params.resellerTier === 'ENTERPRISE') {
    discountBps = Math.min(1000, discountBps + 50); // additional 0.5%
  }

  // Integer kobo arithmetic: discount = round((faceValue * discountBps) / 10000)
  const discountKobo = Math.round((faceValueKobo * discountBps) / 10000);
  const finalPriceKobo = Math.max(0, faceValueKobo - discountKobo + product.feeKobo);
  assertIntegerKobo(finalPriceKobo);

  return {
    productId: product.id,
    sku: product.sku,
    category: product.category as ServiceCategory,
    providerCode: product.providerCode,
    productName: product.name,
    faceValueKobo,
    discountKobo,
    feeKobo: product.feeKobo,
    finalPriceKobo,
    discountPercentBps: discountBps,
    isPurchasable: true,
  };
}
