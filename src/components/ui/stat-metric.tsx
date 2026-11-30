import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

export interface StatMetricProps {
  label: string;
  value: string;
  caption: string;
  icon?: ReactNode;
  accent?: 'default' | 'electric' | 'navy';
  href?: string;
  className?: string;
}

export function StatMetric({
  label,
  value,
  caption,
  icon,
  accent = 'default',
  href,
  className,
}: StatMetricProps) {
  const isNavy = accent === 'navy';
  const isElectric = accent === 'electric';

  const cardBody = (
    <div
      className={cn(
        'flex h-full flex-col justify-between rounded-xl border px-5 py-4 transition-all duration-150',
        isNavy
          ? 'border-[#1E3566] bg-gradient-to-br from-[#101D3A] to-[#172F62] text-white shadow-[0_8px_24px_-6px_rgba(16,29,58,0.22)]'
          : isElectric
            ? 'border-[#287BFF]/30 dark:border-[#287BFF]/40 bg-[#E8F0FF]/45 dark:bg-[#172F62]/40 text-[#101D3A] dark:text-white shadow-[0_1px_2px_0_rgba(16,29,58,0.04)]'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] text-[#101D3A] dark:text-white shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] dark:shadow-[0_1px_3px_0_rgba(0,0,0,0.4)]',
        href && 'hover:border-[#287BFF]/60 hover:shadow-md',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            'text-xs font-medium',
            isNavy ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400',
          )}
        >
          {label}
        </span>
        {icon ? (
          <span
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
              isNavy
                ? 'bg-white/10 text-[#93C5FD]'
                : 'bg-slate-100 dark:bg-slate-800/80 text-[#287BFF] dark:text-[#60A5FA]',
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>

      <div
        className={cn(
          'mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums',
          isNavy ? 'text-white' : 'text-[#101D3A] dark:text-white',
        )}
      >
        {value}
      </div>

      <span
        className={cn(
          'mt-2 text-xs',
          isNavy ? 'text-slate-300/90' : 'text-slate-500 dark:text-slate-400',
        )}
      >
        {caption}
      </span>
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#287BFF]"
      >
        {cardBody}
      </Link>
    );
  }

  return cardBody;
}
