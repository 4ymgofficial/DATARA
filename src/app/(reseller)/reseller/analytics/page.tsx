import { SUPPORTED_NETWORKS } from '@/config/app';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/data-states';

export const metadata = {
  title: 'Analytics — Reseller',
};

export default function ResellerAnalyticsPage() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Network Sales Mix &amp; Velocity (Placeholder)</CardTitle>
          <CardDescription>
            Tracks bundle throughput across {SUPPORTED_NETWORKS.map((n) => n.code).join(', ')} once
            live order telemetry is recorded.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState
            title="Analytics awaiting live order history"
            description="Phase 01 intentionally omits fabricated sales charts. Real PostgreSQL aggregations will populate this view in Phase 05."
          />
        </CardContent>
      </Card>
    </div>
  );
}
