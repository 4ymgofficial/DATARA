import { Info } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export interface PlaceholderBannerProps {
  title: string;
  description: string;
  phaseTag?: string;
  className?: string;
}

export function PlaceholderBanner({
  title,
  description,
  phaseTag = 'Phase 01 Foundation Preview',
  className,
}: PlaceholderBannerProps) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col gap-2 rounded-xl border border-[#287BFF]/20 dark:border-[#287BFF]/35 bg-[#E8F0FF]/60 dark:bg-[#172F62]/35 px-5 py-4 sm:flex-row sm:items-start sm:justify-between transition-colors',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#287BFF]" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[#101D3A] dark:text-white">{title}</p>
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{description}</p>
        </div>
      </div>
      <span className="shrink-0 text-xs font-medium text-[#172F62] dark:text-[#E8F0FF] whitespace-nowrap">
        {phaseTag}
      </span>
    </div>
  );
}
