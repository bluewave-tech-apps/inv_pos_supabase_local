/**
 * Executive Fulfillment Dashboard Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T078
 * @module routes/fulfillment/index
 */

import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { getFulfillmentDashboardKPIsFn } from '@/modules/fulfillment/api/fulfillment-dashboard.server';
import { FulfillmentKpiCards } from '@/modules/fulfillment/components/dashboard/FulfillmentKpiCards';
import { FulfillmentStatusChart } from '@/modules/fulfillment/components/dashboard/FulfillmentStatusChart';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Layers,
  Package,
  Truck,
  Store,
  ShieldCheck,
  ShieldAlert,
  Navigation,
  Settings,
  ArrowRight,
} from 'lucide-react';

export const Route = createFileRoute('/fulfillment/')({
  component: FulfillmentDashboardPage,
});

function FulfillmentDashboardPage() {
  const companyId = '1';

  const { data: kpis, isLoading } = useQuery({
    queryKey: ['fulfillment-dashboard-kpis', companyId],
    queryFn: () => getFulfillmentDashboardKPIsFn({ data: { companyId } }),
  });

  const defaultKpis = {
    pendingAllocations: 0,
    activePickingTasks: 0,
    readyForPacking: 0,
    readyForDispatch: 0,
    inTransitDeliveries: 0,
    pendingDeliveryReviews: 0,
    openExceptions: 0,
    completedToday: 0,
    statusBreakdown: {},
  };

  const activeKpis = kpis ?? defaultKpis;

  const quickActions = [
    { title: 'Allocation Queue', desc: 'Assign warehouse & reserves', to: '/fulfillment/allocation', icon: Layers, color: 'text-blue-600' },
    { title: 'Picking Waves', desc: 'Scan barcodes & pick items', to: '/fulfillment/picking', icon: Package, color: 'text-indigo-600' },
    { title: 'Packing Stations', desc: 'Multi-package carton packing', to: '/fulfillment/packing', icon: Package, color: 'text-sky-600' },
    { title: 'Dispatch Center', desc: 'Carrier handover & 3PL sync', to: '/fulfillment/dispatch', icon: Truck, color: 'text-amber-600' },
    { title: 'Customer Pickups', desc: 'Verify OTP & hand over parcels', to: '/fulfillment/pickup', icon: Store, color: 'text-emerald-600' },
    { title: 'Fleetbase Fleet Hub', desc: 'Addresses, order types & live fleet', to: '/fulfillment/fleetbase', icon: Truck, color: 'text-blue-600' },
    { title: 'Delivery Reviews', desc: 'Audit photo & signature proofs', to: '/fulfillment/review', icon: ShieldCheck, color: 'text-purple-600' },
    { title: 'Live Fleet Tracking', desc: 'Active driver GPS telemetry', to: '/fulfillment/tracking', icon: Navigation, color: 'text-blue-500' },
    { title: 'Exceptions Queue', desc: 'Damaged & shortage tickets', to: '/fulfillment/exceptions', icon: ShieldAlert, color: 'text-destructive' },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Page Title Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fulfillment & Logistics Command Center</h1>
          <p className="text-sm text-muted-foreground">
            End-to-end operational visibility: allocation, picking, packing, dispatch, and proof of delivery
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/fulfillment/fleetbase">
            <Button variant="outline" size="sm" className="gap-1.5 border-blue-200 text-blue-700 hover:bg-blue-50">
              <Truck className="w-4 h-4 text-blue-600" /> Fleetbase Hub
            </Button>
          </Link>
          <Link to="/fulfillment/settings">
            <Button variant="outline" size="sm" className="gap-1.5">
              <Settings className="w-4 h-4" /> Settings
            </Button>
          </Link>
          <Link to="/fulfillment/orders">
            <Button size="sm" className="gap-1.5">
              View All Orders <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards Row */}
      <FulfillmentKpiCards kpis={activeKpis} isLoading={isLoading} />

      {/* Distribution Chart */}
      <FulfillmentStatusChart
        statusBreakdown={activeKpis.statusBreakdown}
        isLoading={isLoading}
      />

      {/* Quick Access Tiles */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Operational Workflows</CardTitle>
          <CardDescription>Direct navigation to warehouse stations and last-mile dispatch counters</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {quickActions.map((action, idx) => {
              const Icon = action.icon;
              return (
                <Link key={idx} to={action.to}>
                  <div className="p-3.5 rounded-lg border hover:border-primary/50 hover:bg-muted/40 transition-all cursor-pointer space-y-1.5 bg-card">
                    <div className="flex items-center gap-2">
                      <Icon className={`w-4 h-4 ${action.color}`} />
                      <span className="font-semibold text-xs text-foreground">{action.title}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{action.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
