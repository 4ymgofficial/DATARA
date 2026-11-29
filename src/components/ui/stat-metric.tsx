import { cn } from '@/lib/utils/cn';

export interface StatMetricProps {
  label: string;
  value: string;
  caption: string;
  className?: string;
}

export function StatMetric({ label, value, caption, className }: StatMetricProps) {
  return (
    <div
      className={cn(
        'flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101D3A] px-5 py-4 shadow-[0_1px_2px_0_rgba(16,29,58,0.04)] dark:shadow-[0_1px_3px_0_rgba(0,0,0,0.4)] transition-colors duration-150',
        className,
      )}
    >
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
      <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#101D3A] dark:text-white tabular-nums">
        {value}
      </div>
      <span className="mt-2 text-xs text-slate-500 dark:text-slate-400">{caption}</span>
    </div>
  );
}
