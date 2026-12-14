/**
 * Executive Fulfillment Dashboard Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T078
 * @module routes/fulfillment/index
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute, Link } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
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
  errorComponent: FulfillmentErrorBoundary,
});

function FulfillmentDashboardPage() {
  const { t } = useTranslation('fulfillment');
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
    {
      title: t('pages.dashboard.tiles.allocationTitle'),
      desc: t('pages.dashboard.tiles.allocationDesc'),
      to: '/fulfillment/allocation',
      icon: Layers,
      color: 'text-blue-600',
    },
    {
      title: t('pages.dashboard.tiles.pickingTitle'),
      desc: t('pages.dashboard.tiles.pickingDesc'),
      to: '/fulfillment/picking',
      icon: Package,
      color: 'text-indigo-600',
    },
    {
      title: t('pages.dashboard.tiles.packingTitle'),
      desc: t('pages.dashboard.tiles.packingDesc'),
      to: '/fulfillment/packing',
      icon: Package,
      color: 'text-sky-600',
    },
    {
      title: t('pages.dashboard.tiles.dispatchTitle'),
      desc: t('pages.dashboard.tiles.dispatchDesc'),
      to: '/fulfillment/dispatch',
      icon: Truck,
      color: 'text-amber-600',
    },
    {
      title: t('pages.dashboard.tiles.pickupTitle'),
      desc: t('pages.dashboard.tiles.pickupDesc'),
      to: '/fulfillment/pickup',
      icon: Store,
      color: 'text-emerald-600',
    },
    {
      title: t('pages.dashboard.tiles.fleetbaseTitle'),
      desc: t('pages.dashboard.tiles.fleetbaseDesc'),
      to: '/fulfillment/fleetbase',
      icon: Truck,
      color: 'text-blue-600',
    },
    {
      title: t('pages.dashboard.tiles.reviewTitle'),
      desc: t('pages.dashboard.tiles.reviewDesc'),
      to: '/fulfillment/review',
      icon: ShieldCheck,
      color: 'text-purple-600',
    },
    {
      title: t('pages.dashboard.tiles.trackingTitle'),
      desc: t('pages.dashboard.tiles.trackingDesc'),
      to: '/fulfillment/tracking',
      icon: Navigation,
      color: 'text-blue-500',
    },
    {
      title: t('pages.dashboard.tiles.exceptionsTitle'),
      desc: t('pages.dashboard.tiles.exceptionsDesc'),
      to: '/fulfillment/exceptions',
      icon: ShieldAlert,
      color: 'text-destructive',
    },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Page Title Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t('pages.dashboard.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('pages.dashboard.subtitle')}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/fulfillment/fleetbase">
            <Button variant="outline" size="sm" className="gap-1.5 border-blue-200 text-blue-700 hover:bg-blue-50">
              <Truck className="w-4 h-4 text-blue-600" /> {t('pages.dashboard.fleetbaseHubBtn')}
            </Button>
          </Link>
          <Link to="/fulfillment/settings">
            <Button variant="outline" size="sm" className="gap-1.5">
              <Settings className="w-4 h-4" /> {t('pages.dashboard.settingsBtn')}
            </Button>
          </Link>
          <Link to="/fulfillment/orders">
            <Button size="sm" className="gap-1.5">
              {t('pages.dashboard.viewAllOrdersBtn')}{' '}
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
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
          <CardTitle className="text-base font-semibold">
            {t('pages.dashboard.workflowsTitle')}
          </CardTitle>
          <CardDescription>{t('pages.dashboard.workflowsDesc')}</CardDescription>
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
