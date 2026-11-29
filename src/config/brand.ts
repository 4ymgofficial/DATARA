/**
 * Central Brand Configuration — DATARA
 *
 * All commercial naming, tagline, domain, support contacts, currency formatting,
 * and visual palette tokens flow from this single configuration module.
 * Update only this file (or optional NEXT_PUBLIC_BRAND_* env overrides) to adjust
 * public branding across metadata, manifests, navigation, and portals.
 */

export interface BrandConfig {
  readonly codename: string;
  readonly name: string;
  readonly shortName: string;
  readonly legalEntityPlaceholder: string;
  readonly tagline: string;
  readonly description: string;
  readonly domain: string;
  readonly supportEmail: string;
  readonly supportPhone: string;
  readonly country: {
    readonly code: 'NG';
    readonly name: 'Nigeria';
    readonly timezone: 'Africa/Lagos';
  };
  readonly currency: {
    readonly code: 'NGN';
    readonly symbol: '₦';
    readonly subunitName: 'kobo';
    readonly subunitsPerUnit: 100;
  };
  readonly palette: {
    readonly midnightNavy: '#101D3A';
    readonly royalNavy: '#172F62';
    readonly electricBlue: '#287BFF';
    readonly iceBlue: '#E8F0FF';
    readonly white: '#FFFFFF';
    readonly successGreen: '#16A36A';
    readonly errorRed: '#DC4545';
  };
  readonly pwa: {
    readonly themeColor: string;
    readonly backgroundColor: string;
  };
}

export const brandConfig: BrandConfig = {
  codename: 'DATARA',
  name: process.env.NEXT_PUBLIC_BRAND_NAME || 'DATARA',
  shortName: process.env.NEXT_PUBLIC_BRAND_SHORT_NAME || 'DATARA',
  legalEntityPlaceholder: 'DATARA Digital Services Nigeria',
  tagline: 'Your Data. Your Connection. Your Freedom.',
  description:
    'A premium Nigerian digital connectivity and mobile data services platform built for everyday buyers, resellers, and digital commerce.',
  domain: 'datara.ng',
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@datara.ng',
  supportPhone: '+234 800 000 0000',
  country: {
    code: 'NG',
    name: 'Nigeria',
    timezone: 'Africa/Lagos',
  },
  currency: {
    code: 'NGN',
    symbol: '₦',
    subunitName: 'kobo',
    subunitsPerUnit: 100,
  },
  palette: {
    midnightNavy: '#101D3A',
    royalNavy: '#172F62',
    electricBlue: '#287BFF',
    iceBlue: '#E8F0FF',
    white: '#FFFFFF',
    successGreen: '#16A36A',
    errorRed: '#DC4545',
  },
  pwa: {
    themeColor: '#101D3A',
    backgroundColor: '#FFFFFF',
  },
} as const;
