/**
 * Purchasing Executive Dashboard Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/dashboard
 */

import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  ShoppingBag,
  Truck,
  Plus,
  RefreshCw,
  TrendingUp,
  ShieldAlert,
  ArrowRight,
  DollarSign,
  Boxes,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  getPurchasingDashboardKPIsServerFn,
  getSupplierScorecardsServerFn,
} from '@/modules/purchasing/api/purchasing-reports.api';
import { PurchasingDashboardKPICards } from '@/modules/purchasing/components/dashboard/PurchasingDashboardKPICards';
import { SupplierPerformanceTable } from '@/modules/purchasing/components/reports/SupplierPerformanceTable';

export const Route = createFileRoute('/purchasing/dashboard')({
  component: PurchasingDashboardPage,
});

function PurchasingDashboardPage() {
  const { t } = useTranslation('purchasing');
  const {
    data: kpis,
    isLoading: isLoadingKPIs,
    isError: isErrorKPIs,
    error: kpisError,
    refetch: refetchKPIs,
    isFetching: isFetchingKPIs,
  } = useQuery({
    queryKey: ['purchasing-dashboard-kpis'],
    queryFn: () => getPurchasingDashboardKPIsServerFn({ data: {} }),
  });

  const {
    data: scorecards = [],
    isLoading: isLoadingScorecards,
    isError: isErrorScorecards,
    refetch: refetchScorecards,
  } = useQuery({
    queryKey: ['supplier-scorecards'],
    queryFn: () => getSupplierScorecardsServerFn(),
  });

  const handleRefreshAll = () => {
    refetchKPIs();
    refetchScorecards();
  };

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <LayoutDashboard className="h-6 w-6 text-primary" />
            {t('dashboard.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('dashboard.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t('common.refresh', 'Refresh purchasing metrics')}
            onClick={handleRefreshAll}
            disabled={isFetchingKPIs}
            className="h-9 w-9"
          >
            <RefreshCw
              className={`h-4 w-4 ${isFetchingKPIs ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
          </Button>

          <Button asChild variant="outline" className="gap-1.5">
            <Link to="/purchasing/orders/create">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" /> {t('dashboard.newPo')}
            </Link>
          </Button>

          <Button asChild className="gap-1.5">
            <Link to="/purchasing/receipts/create">
              <Truck className="h-4 w-4" aria-hidden="true" /> {t('dashboard.receiveGoods')}
            </Link>
          </Button>
        </div>
      </div>

      {(isErrorKPIs || isErrorScorecards) && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-2 text-sm text-destructive" role="alert">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {kpisError instanceof Error
                  ? kpisError.message
                  : t('common.loadFailed', 'Failed to load purchasing metrics')}
              </span>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleRefreshAll}>
              {t('common.refresh', 'Retry')}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <PurchasingDashboardKPICards kpis={kpis || null} isLoading={isLoadingKPIs} />

      {/* Navigation Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/purchasing/orders" className="block">
          <Card className="hover:border-primary/50 transition-colors shadow-sm cursor-pointer">
            <CardContent className="pt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-md text-primary">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">{t('dashboard.quickOrdersTitle')}</div>
                  <div className="text-xs text-muted-foreground">{t('dashboard.quickOrdersDesc')}</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
            </CardContent>
          </Card>
        </Link>

        <Link to="/purchasing/receipts" className="block">
          <Card className="hover:border-primary/50 transition-colors shadow-sm cursor-pointer">
            <CardContent className="pt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-500/10 rounded-md text-blue-600">
                  <Truck className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">{t('dashboard.quickReceiptsTitle')}</div>
                  <div className="text-xs text-muted-foreground">{t('dashboard.quickReceiptsDesc')}</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
            </CardContent>
          </Card>
        </Link>

        <Link to="/purchasing/reports/price-variance" className="block">
          <Card className="hover:border-primary/50 transition-colors shadow-sm cursor-pointer">
            <CardContent className="pt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/10 rounded-md text-emerald-600">
                  <DollarSign className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">{t('dashboard.quickPpvTitle')}</div>
                  <div className="text-xs text-muted-foreground">{t('dashboard.quickPpvDesc')}</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Supplier Performance Scorecards */}
      <Card className="shadow-sm">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle as="h2" className="text-base font-semibold">{t('dashboard.scorecardsTitle')}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {t('dashboard.scorecardsSubtitle')}
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <SupplierPerformanceTable
            scorecards={scorecards}
            isLoading={isLoadingScorecards}
          />
        </CardContent>
      </Card>
    </div>
  );
}

