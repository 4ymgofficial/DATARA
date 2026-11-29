import React from 'react';
import { cn } from '@/lib/utils/cn';
import { NetworkCode } from '@/types/domain';

export type NetworkLogoCode = NetworkCode | 'MTN' | 'AIRTEL' | 'GLO' | '9MOBILE' | 'NINE_MOBILE' | string;

export interface NetworkLogoProps {
  network: NetworkLogoCode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'badge' | 'icon' | 'pill' | 'card-header';
  className?: string;
  showLabel?: boolean;
}

const sizeClasses = {
  sm: {
    icon: 'h-6 w-6 text-[10px]',
    badge: 'h-7 px-2.5 py-0.5 text-xs',
    container: 'h-6 w-6',
  },
  md: {
    icon: 'h-10 w-10 text-xs',
    badge: 'h-9 px-3 py-1 text-xs',
    container: 'h-10 w-10',
  },
  lg: {
    icon: 'h-12 w-12 text-sm',
    badge: 'h-11 px-4 py-1.5 text-sm',
    container: 'h-12 w-12',
  },
  xl: {
    icon: 'h-16 w-16 text-base',
    badge: 'h-14 px-5 py-2 text-base',
    container: 'h-16 w-16',
  },
};

export function normalizeNetworkCode(code: string): 'MTN' | 'AIRTEL' | 'GLO' | '9MOBILE' {
  const upper = (code || '').toUpperCase().trim();
  if (upper.includes('MTN')) return 'MTN';
  if (upper.includes('AIRTEL')) return 'AIRTEL';
  if (upper.includes('GLO')) return 'GLO';
  if (upper.includes('9MOBILE') || upper.includes('NINE') || upper.includes('ETISALAT')) return '9MOBILE';
  return 'MTN';
}

export function NetworkLogo({
  network,
  size = 'md',
  variant = 'badge',
  className,
  showLabel = false,
}: NetworkLogoProps) {
  const norm = normalizeNetworkCode(network);
  const sz = sizeClasses[size];

  if (variant === 'icon') {
    return (
      <div
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-xl font-bold shadow-xs transition-transform select-none',
          sz.icon,
          norm === 'MTN' && 'bg-[#FFCC00] text-[#101D3A]',
          norm === 'AIRTEL' && 'bg-[#E60000] text-white',
          norm === 'GLO' && 'bg-[#00843D] text-white',
          norm === '9MOBILE' && 'bg-[#005F60] text-[#99CC00]',
          className,
        )}
        aria-label={`${norm} logo`}
      >
        {norm === 'MTN' && (
          <svg viewBox="0 0 40 40" className="h-full w-full p-1" fill="none">
            <ellipse cx="20" cy="20" rx="17" ry="12" fill="#FFCC00" stroke="#101D3A" strokeWidth="2.5" />
            <text x="20" y="24" textAnchor="middle" fill="#101D3A" fontWeight="900" fontSize="11" fontFamily="system-ui, sans-serif" letterSpacing="-0.5px">MTN</text>
          </svg>
        )}
        {norm === 'AIRTEL' && (
          <svg viewBox="0 0 40 40" className="h-full w-full p-1" fill="none">
            <rect width="40" height="40" rx="10" fill="#E60000" />
            <path
              d="M12 28C12 21 16 14 24 14C27.5 14 29 16.5 28 19C26.5 22.5 22 23 20 23C16 23 15 26 18 26C21 26 23 24.5 25 22"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="27" cy="13" r="2.5" fill="#FFFFFF" />
          </svg>
        )}
        {norm === 'GLO' && (
          <svg viewBox="0 0 40 40" className="h-full w-full p-1" fill="none">
            <circle cx="20" cy="20" r="18" fill="#00843D" />
            <circle cx="20" cy="20" r="14" fill="url(#glo-grad)" />
            <defs>
              <linearGradient id="glo-grad" x1="10" y1="10" x2="30" y2="30" gradientUnits="userSpaceOnUse">
                <stop stopColor="#22C55E" />
                <stop offset="1" stopColor="#00843D" />
              </linearGradient>
            </defs>
            <text x="20" y="25" textAnchor="middle" fill="#FFFFFF" fontWeight="900" fontSize="13" fontFamily="system-ui, sans-serif" fontStyle="italic">glo</text>
          </svg>
        )}
        {norm === '9MOBILE' && (
          <svg viewBox="0 0 40 40" className="h-full w-full p-1" fill="none">
            <rect width="40" height="40" rx="10" fill="#005F60" />
            <path
              d="M20 10C15 10 12 14 12 19C12 24 15 27 19 27C23 27 26 24 26 19C26 14 23 10 20 10ZM20 22C17.5 22 16 19.8 16 17.5C16 15.2 17.5 13.5 20 13.5C22.5 13.5 23 15.2 23 17.5C23 19.8 21.5 22 20 22Z"
              fill="#99CC00"
            />
            <path
              d="M25 15V27C25 29.5 23.5 31 20 31"
              stroke="#99CC00"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle cx="28" cy="11" r="2" fill="#99CC00" />
          </svg>
        )}
      </div>
    );
  }

  // Default: Brand badge with clean emblem + typography
  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 rounded-xl border font-medium transition-all select-none',
        sz.badge,
        norm === 'MTN' && 'border-[#E5B800] bg-[#FFFBEB] dark:bg-[#FFCC00]/10 text-[#101D3A] dark:text-[#FCD34D]',
        norm === 'AIRTEL' && 'border-red-200 bg-red-50 dark:bg-red-950/30 text-[#DC2626] dark:text-red-400',
        norm === 'GLO' && 'border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 text-[#00843D] dark:text-emerald-400',
        norm === '9MOBILE' && 'border-teal-200 bg-teal-50 dark:bg-teal-950/30 text-[#005F60] dark:text-teal-300',
        className,
      )}
    >
      <div className={cn('relative shrink-0 overflow-hidden rounded-lg', sz.container)}>
        {norm === 'MTN' && (
          <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
            <rect width="32" height="32" rx="6" fill="#FFCC00" />
            <ellipse cx="16" cy="16" rx="12" ry="8" fill="#FFCC00" stroke="#101D3A" strokeWidth="2" />
            <text x="16" y="19" textAnchor="middle" fill="#101D3A" fontWeight="900" fontSize="8" fontFamily="system-ui, sans-serif">MTN</text>
          </svg>
        )}
        {norm === 'AIRTEL' && (
          <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
            <rect width="32" height="32" rx="6" fill="#E60000" />
            <path
              d="M10 22C10 16 13 11 19 11C22 11 23 13 22 15C21 18 17 18 16 18C13 18 12 20 14 20C17 20 18 19 20 17"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="22" cy="10" r="1.8" fill="#FFFFFF" />
          </svg>
        )}
        {norm === 'GLO' && (
          <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
            <rect width="32" height="32" rx="6" fill="#00843D" />
            <circle cx="16" cy="16" r="11" fill="url(#glo-card-grad)" />
            <defs>
              <linearGradient id="glo-card-grad" x1="8" y1="8" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                <stop stopColor="#22C55E" />
                <stop offset="1" stopColor="#00843D" />
              </linearGradient>
            </defs>
            <text x="16" y="20" textAnchor="middle" fill="#FFFFFF" fontWeight="900" fontSize="10" fontFamily="system-ui, sans-serif" fontStyle="italic">glo</text>
          </svg>
        )}
        {norm === '9MOBILE' && (
          <svg viewBox="0 0 32 32" className="h-full w-full" fill="none">
            <rect width="32" height="32" rx="6" fill="#005F60" />
            <path
              d="M16 8C12 8 9.5 11 9.5 15C9.5 19 12 21.5 15 21.5C18 21.5 20.5 19 20.5 15C20.5 11 18 8 16 8ZM16 17.5C14 17.5 13 15.5 13 14C13 12.5 14 11 16 11C18 11 18.5 12.5 18.5 14C18.5 15.5 17.5 17.5 16 17.5Z"
              fill="#99CC00"
            />
            <path d="M20 12V22C20 24 18.5 25 16 25" stroke="#99CC00" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        )}
      </div>

      <span className="font-semibold tracking-tight">
        {norm === 'MTN' && 'MTN Nigeria'}
        {norm === 'AIRTEL' && 'Airtel Nigeria'}
        {norm === 'GLO' && 'Glo Mobile'}
        {norm === '9MOBILE' && '9mobile'}
      </span>

      {showLabel && (
        <span className="text-[11px] opacity-75 font-normal">
          {norm === 'MTN' && 'NGN · 4G/5G'}
          {norm === 'AIRTEL' && 'NGN · 4G/5G'}
          {norm === 'GLO' && 'NGN · 4G'}
          {norm === '9MOBILE' && 'NGN · 4G'}
        </span>
      )}
    </div>
  );
}

export const NETWORK_METADATA = {
  MTN: {
    code: 'MTN',
    name: 'MTN Nigeria',
    tagline: 'Everywhere you go',
    colorHex: '#FFCC00',
    textTone: '#101D3A',
    description: 'Fastest 4G & 5G nationwide data coverage across all 36 Nigerian states.',
    popularAllowance: '10 GB',
    popularPrice: '₦3,000',
  },
  AIRTEL: {
    code: 'AIRTEL',
    name: 'Airtel Nigeria',
    tagline: 'The smartphone network',
    colorHex: '#E60000',
    textTone: '#FFFFFF',
    description: 'Reliable high-speed broadband, corporate gifting, and direct bundles.',
    popularAllowance: '10 GB',
    popularPrice: '₦3,000',
  },
  GLO: {
    code: 'GLO',
    name: 'Glo Mobile',
    tagline: 'Grandmasters of data',
    colorHex: '#00843D',
    textTone: '#FFFFFF',
    description: 'Maximum data volume per Naira for streaming, gaming, and remote work.',
    popularAllowance: '10 GB',
    popularPrice: '₦2,800',
  },
  NINE_MOBILE: {
    code: '9MOBILE',
    name: '9mobile',
    tagline: 'Here for you',
    colorHex: '#005F60',
    textTone: '#99CC00',
    description: 'Low-latency connections tailored for metropolitan businesses and developers.',
    popularAllowance: '9.5 GB',
    popularPrice: '₦3,000',
  },
} as const;
