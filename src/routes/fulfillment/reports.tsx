/**
 * Fulfillment Operational Reports Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T078
 * @module routes/fulfillment/reports
 */

import React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { getFulfillmentDashboardKPIsFn } from '@/modules/fulfillment/api/fulfillment-dashboard.server';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BarChart3, Download, TrendingUp, CheckCircle, AlertTriangle } from 'lucide-react';

export const Route = createFileRoute('/fulfillment/reports')({
  component: FulfillmentReportsPage,
});

function FulfillmentReportsPage() {
  const companyId = '1';

  const { data: kpis, isLoading } = useQuery({
    queryKey: ['fulfillment-reports-kpis', companyId],
    queryFn: () => getFulfillmentDashboardKPIsFn({ data: { companyId } }),
  });

  const totalOrders = Object.values(kpis?.statusBreakdown || {}).reduce((a, b) => a + b, 0);
  const deliveredOrders = kpis?.statusBreakdown?.['DELIVERED'] || 0;
  const deliveryRate = totalOrders > 0 ? ((deliveredOrders / totalOrders) * 100).toFixed(1) : '100.0';

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fulfillment Performance Reports</h1>
          <p className="text-sm text-muted-foreground">
            Warehouse throughput, SLA compliance, turnaround times, and last-mile metrics
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5 text-xs">
          <Download className="w-4 h-4" /> Export Report (CSV)
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              Delivery Success Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{deliveryRate}%</div>
            <p className="text-xs text-muted-foreground mt-1">Orders delivered successfully</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              Open Discrepancies & Exceptions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              {kpis?.openExceptions || 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Damage, shortage, or failed delivery tickets</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              Today's Throughput
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              {kpis?.completedToday || 0} Orders
            </div>
            <p className="text-xs text-muted-foreground mt-1">Closed and verified today</p>
          </CardContent>
        </Card>
      </div>

      {/* Summary Table */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Operational Pipeline Breakdown</CardTitle>
          <CardDescription>Order counts by fulfillment workflow stage</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Object.entries(kpis?.statusBreakdown || {}).map(([status, count]) => (
              <div key={status} className="flex items-center justify-between p-2.5 border rounded-lg text-xs">
                <span className="font-medium text-foreground">{status.replace(/_/g, ' ')}</span>
                <span className="font-mono font-bold">{count}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
