import React from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  TrendingUp,
  ShoppingBag,
  Clock,
  AlertCircle,
  Truck,
  FileText,
  ShieldAlert,
  Plus,
  DollarSign,
} from 'lucide-react';
import { getSalesDashboardMetricsServerFn } from '../../api/sales-dashboard.api';

export const SalesDashboard: React.FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['sales-dashboard-metrics'],
    queryFn: () => getSalesDashboardMetricsServerFn(),
  });

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-primary" />
            Commercial Sales Command Center
          </h1>
          <p className="text-sm text-muted-foreground">
            Unified omnichannel order pipeline, multi-warehouse fulfillment, invoicing governance, and customer AR exposure.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/sales/orders/create">
            <Button>
              <Plus className="w-4 h-4 mr-1.5" />
              New Sales Order
            </Button>
          </Link>
          <Link to="/sales/fulfillment">
            <Button variant="outline">
              <Truck className="w-4 h-4 mr-1.5" />
              Fulfillment Queue
            </Button>
          </Link>
          <Link to="/sales/invoices">
            <Button variant="outline">
              <FileText className="w-4 h-4 mr-1.5" />
              Invoices
            </Button>
          </Link>
          <Link to="/sales/credit">
            <Button variant="outline">
              <ShieldAlert className="w-4 h-4 mr-1.5" />
              Credit Control
            </Button>
          </Link>
        </div>
      </div>

      {isLoading || !data ? (
        <div className="py-12 text-center text-muted-foreground text-sm">
          Loading real-time commercial metrics...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Posted Revenue</span>
                  <DollarSign className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-bold font-mono mt-2">
                  ${Number(data.totalRevenue).toLocaleString()}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  Across {data.postedInvoicesCount} issued invoices
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Total Sales Orders</span>
                  <ShoppingBag className="w-4 h-4 text-primary" />
                </div>
                <div className="text-2xl font-bold font-mono mt-2">{data.ordersCount}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  Pending Approvals: {data.pendingApprovalsCount}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Open Receivables (AR)</span>
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                </div>
                <div className="text-2xl font-bold font-mono text-amber-700 mt-2">
                  ${Number(data.outstandingReceivables).toLocaleString()}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  Active Credit Holds: {data.activeCreditHoldsCount}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Avg Fulfillment Cycle</span>
                  <Clock className="w-4 h-4 text-blue-600" />
                </div>
                <div className="text-2xl font-bold font-mono mt-2">
                  {data.avgFulfillmentCycleHours} hrs
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  Order creation to Goods Issue
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="border-b">
                <CardTitle className="text-base">Sales Channel Performance</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-3">
                {data.channelBreakdown.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No channel activity recorded yet.</p>
                ) : (
                  data.channelBreakdown.map((ch) => (
                    <div
                      key={ch.channel}
                      className="flex items-center justify-between border-b last:border-0 pb-2 last:pb-0 text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{ch.channel}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {ch.orders} order(s)
                        </span>
                      </div>
                      <span className="font-mono font-semibold">
                        ${ch.revenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b">
                <CardTitle className="text-base">Order Lifecycle Pipeline</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-3">
                {data.statusBreakdown.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No sales orders yet.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {data.statusBreakdown.map((s) => (
                      <Link
                        key={s.status}
                        to="/sales/orders"
                        className="flex items-center justify-between rounded-md border p-2.5 hover:bg-muted/40 transition-colors text-sm"
                      >
                        <span className="font-medium text-xs">{s.status}</span>
                        <Badge variant="secondary" className="font-mono">
                          {s.count}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
