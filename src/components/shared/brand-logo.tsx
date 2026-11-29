import Link from 'next/link';
import { brandConfig } from '@/config/brand';
import { cn } from '@/lib/utils/cn';

export function DataraLogoMark({
  tone = 'auto',
  className,
}: {
  tone?: 'dark' | 'light' | 'auto';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg shadow-xs transition-colors',
        tone === 'light'
          ? 'bg-[#172F62] ring-1 ring-white/15'
          : tone === 'dark'
            ? 'bg-[#101D3A]'
            : 'bg-[#101D3A] dark:bg-[#172F62] dark:ring-1 dark:ring-white/15',
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
        <path
          d="M8 7H15.5C20.7467 7 25 11.0294 25 16C25 20.9706 20.7467 25 15.5 25H8V7Z"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 12H15.2C17.851 12 20 13.7909 20 16C20 18.2091 17.851 20 15.2 20H12.5V12Z"
          fill="#287BFF"
        />
        <circle cx="24" cy="9" r="2.2" fill="#287BFF" />
      </svg>
    </span>
  );
}

export function BrandWordmark({
  href = '/',
  tone = 'auto',
  className,
}: {
  href?: string;
  tone?: 'dark' | 'light' | 'auto';
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#287BFF] rounded-md transition-colors',
        tone === 'light'
          ? 'text-white'
          : tone === 'dark'
            ? 'text-[#101D3A]'
            : 'text-[#101D3A] dark:text-white',
        className,
      )}
    >
      <DataraLogoMark tone={tone} />
      <span className="tracking-tight">{brandConfig.name}</span>
    </Link>
  );
}
