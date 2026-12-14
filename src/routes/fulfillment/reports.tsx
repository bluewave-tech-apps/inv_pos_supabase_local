/**
 * Fulfillment Operational Reports Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T078
 * @module routes/fulfillment/reports
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { formatLocaleNumber } from '@/lib/i18n/format';
import { translateFulfillmentEnum } from '@/modules/fulfillment/utils/fulfillment-i18n';
import { useQuery } from '@tanstack/react-query';
import { getFulfillmentDashboardKPIsFn } from '@/modules/fulfillment/api/fulfillment-dashboard.server';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BarChart3, Download, TrendingUp, CheckCircle, AlertTriangle } from 'lucide-react';

export const Route = createFileRoute('/fulfillment/reports')({
  component: FulfillmentReportsPage,
  errorComponent: FulfillmentErrorBoundary,
});

function FulfillmentReportsPage() {
  const { t, i18n } = useTranslation('fulfillment');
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
          <h1 className="text-2xl font-bold tracking-tight">{t('pages.reports.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('pages.reports.subtitle')}
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5 text-xs">
          <Download className="w-4 h-4" /> {t('pages.reports.exportCsv')}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              {t('pages.reports.kpis.deliveryRateTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600" dir="ltr">{deliveryRate}%</div>
            <p className="text-xs text-muted-foreground mt-1">
              {t('pages.reports.kpis.deliveryRateDesc')}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              {t('pages.reports.kpis.openExceptionsTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              {formatLocaleNumber(kpis?.openExceptions || 0, i18n.language)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t('pages.reports.kpis.openExceptionsDesc')}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground">
              {t('pages.reports.kpis.todayThroughputTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              {t('pages.reports.kpis.todayOrders', {
                count: formatLocaleNumber(kpis?.completedToday || 0, i18n.language) as unknown as number,
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t('pages.reports.kpis.todayThroughputDesc')}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Summary Table */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">{t('pages.reports.breakdownTitle')}</CardTitle>
          <CardDescription>{t('pages.reports.breakdownDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Object.entries(kpis?.statusBreakdown || {}).map(([status, count]) => (
              <div key={status} className="flex items-center justify-between p-2.5 border rounded-lg text-xs">
                <span className="font-medium text-foreground">
                  {translateFulfillmentEnum(t, 'statuses', status)}
                </span>
                <span className="font-mono font-bold">
                  {formatLocaleNumber(count, i18n.language)}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
