import { formatNairaFromKobo } from '@/lib/utils/currency';
import { cn } from '@/lib/utils/cn';
import type { KoboAmount } from '@/types/domain';

export function CurrencyDisplay({
  amountKobo,
  showFraction = true,
  className,
}: {
  amountKobo: KoboAmount;
  showFraction?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('font-mono tabular-nums', className)}>
      {formatNairaFromKobo(amountKobo, { showFraction })}
    </span>
  );
}
