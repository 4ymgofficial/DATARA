import { formatNairaFromKobo } from '@/lib/utils/currency';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatMetric } from '@/components/ui/stat-metric';
import { EmptyState } from '@/components/ui/data-states';

export const metadata = {
  title: 'Earnings — Reseller',
};

export default function ResellerEarningsPage() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatMetric
          label="Realized Margin (Preview)"
          value={formatNairaFromKobo(0)}
          caption="Calculated from completed wholesale orders"
        />
        <StatMetric
          label="Pending Settlements"
          value={formatNairaFromKobo(0)}
          caption="No live settlement payouts in Phase 01"
        />
        <StatMetric
          label="Commission Policy"
          value="Spread-Based"
          caption="Retail minus Reseller PriceBook"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Commission &amp; Margin Statements</CardTitle>
          <CardDescription>
            Reseller earnings are derived strictly from verified ledger settlements in Phase 05.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState
            title="No live earnings statements in Phase 01"
            description="Once live wholesale fulfilment and double-entry commission postings are enabled, monthly NGN settlement breakdowns will appear here."
          />
        </CardContent>
      </Card>
    </div>
  );
}
