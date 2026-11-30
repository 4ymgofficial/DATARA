import Link from 'next/link';
import { AlertCircle, Inbox } from 'lucide-react';
import { Button, buttonClassName } from './button';
import { cn } from '@/lib/utils/cn';

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  actionHref,
  className,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/40 px-6 py-10 text-center transition-colors',
        className,
      )}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D3A] text-slate-500 dark:text-slate-400 shadow-2xs">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <h4 className="mt-3.5 text-sm font-semibold text-[#101D3A] dark:text-white">{title}</h4>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        {description}
      </p>
      {actionLabel && actionHref ? (
        <Link
          href={actionHref}
          className={cn(buttonClassName({ variant: 'outline', size: 'sm' }), 'mt-4')}
        >
          {actionLabel}
        </Link>
      ) : actionLabel && onAction ? (
        <Button variant="outline" size="sm" onClick={onAction} className="mt-4">
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load records',
  description,
  onRetry,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50/60 dark:bg-red-950/30 px-6 py-10 text-center transition-colors"
    >
      <AlertCircle className="h-6 w-6 text-[#DC4545] dark:text-red-400" aria-hidden="true" />
      <h4 className="mt-3 text-sm font-semibold text-[#101D3A] dark:text-white">{title}</h4>
      <p className="mt-1 max-w-md text-xs text-slate-700 dark:text-slate-300">{description}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          Retry
        </Button>
      ) : null}
    </div>
  );
}

export function TableSkeleton({ rows = 4, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A]">
      <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-3">
        <div className="h-4 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className="grid gap-4 px-4 py-3.5"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((__, colIdx) => (
              <div
                key={colIdx}
                className="h-4 animate-pulse rounded bg-slate-100 dark:bg-slate-800/60"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
