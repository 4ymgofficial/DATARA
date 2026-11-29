import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export type StatusTone = 'success' | 'error' | 'warning' | 'info' | 'neutral';

export interface StatusIndicatorProps {
  tone: StatusTone;
  label: string;
  className?: string;
}

const toneStyles: Record<StatusTone, string> = {
  success: 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-[#16A36A] dark:text-emerald-400',
  error: 'border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 text-[#DC4545] dark:text-red-400',
  warning: 'border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300',
  info: 'border-[#287BFF]/25 dark:border-[#287BFF]/40 bg-[#E8F0FF] dark:bg-[#172F62]/50 text-[#172F62] dark:text-[#E8F0FF]',
  neutral: 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
};

function StatusIcon({ tone }: { tone: StatusTone }) {
  switch (tone) {
    case 'success':
      return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'error':
      return <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    default:
      return <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
}

export function StatusIndicator({ tone, label, className }: StatusIndicatorProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0',
        toneStyles[tone],
        className,
      )}
    >
      <StatusIcon tone={tone} />
      <span>{label}</span>
    </span>
  );
}
