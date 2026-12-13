import React from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';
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
  const { t, i18n } = useTranslation('sales');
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
            {t('dashboard.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('dashboard.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/sales/orders/create">
            <Button>
              <Plus className="w-4 h-4 me-1.5" />
              {t('dashboard.newSalesOrder')}
            </Button>
          </Link>
          <Link to="/sales/fulfillment">
            <Button variant="outline">
              <Truck className="w-4 h-4 me-1.5" />
              {t('dashboard.fulfillmentQueue')}
            </Button>
          </Link>
          <Link to="/sales/invoices">
            <Button variant="outline">
              <FileText className="w-4 h-4 me-1.5" />
              {t('dashboard.invoices')}
            </Button>
          </Link>
          <Link to="/sales/credit">
            <Button variant="outline">
              <ShieldAlert className="w-4 h-4 me-1.5" />
              {t('dashboard.creditControl')}
            </Button>
          </Link>
        </div>
      </div>

      {isLoading || !data ? (
        <div className="py-12 text-center text-muted-foreground text-sm">
          {t('dashboard.loading')}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{t('kpi.postedRevenue')}</span>
                  <DollarSign className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-bold font-mono mt-2">
                  {formatLocaleCurrency(data.totalRevenue, 'EGP', i18n.language)}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {t('dashboard.issuedInvoicesSub', {
                    count: formatLocaleNumber(data.postedInvoicesCount, i18n.language) as unknown as number,
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{t('kpi.totalOrders')}</span>
                  <ShoppingBag className="w-4 h-4 text-primary" />
                </div>
                <div className="text-2xl font-bold font-mono mt-2">
                  {formatLocaleNumber(data.ordersCount, i18n.language)}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {t('dashboard.pendingApprovalsSub', {
                    count: formatLocaleNumber(data.pendingApprovalsCount, i18n.language) as unknown as number,
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{t('kpi.openReceivables')}</span>
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                </div>
                <div className="text-2xl font-bold font-mono text-amber-700 mt-2">
                  {formatLocaleCurrency(data.outstandingReceivables, 'EGP', i18n.language)}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {t('dashboard.activeHoldsSub', {
                    count: formatLocaleNumber(data.activeCreditHoldsCount, i18n.language) as unknown as number,
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{t('dashboard.avgFulfillmentTitle')}</span>
                  <Clock className="w-4 h-4 text-blue-600" />
                </div>
                <div className="text-2xl font-bold font-mono mt-2">
                  {t('common.hoursShort', {
                    count: formatLocaleNumber(data.avgFulfillmentCycleHours, i18n.language) as unknown as number,
                  })}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {t('dashboard.avgFulfillmentSub')}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="border-b">
                <CardTitle className="text-base">{t('kpi.channelPerformance')}</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-3">
                {data.channelBreakdown.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t('dashboard.noChannelActivity')}
                  </p>
                ) : (
                  data.channelBreakdown.map((ch) => (
                    <div
                      key={ch.channel}
                      className="flex items-center justify-between border-b last:border-0 pb-2 last:pb-0 text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          {translateSalesEnum(t, 'salesChannelCode', ch.channel)}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {t('dashboard.channelOrdersCount', { count: ch.orders })}
                        </span>
                      </div>
                      <span className="font-mono font-semibold">
                        {formatLocaleCurrency(ch.revenue, 'EGP', i18n.language)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b">
                <CardTitle className="text-base">{t('dashboard.pipelineTitle')}</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-3">
                {data.statusBreakdown.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t('dashboard.noOrdersYet')}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {data.statusBreakdown.map((s) => (
                      <Link
                        key={s.status}
                        to="/sales/orders"
                        className="flex items-center justify-between rounded-md border p-2.5 hover:bg-muted/40 transition-colors text-sm"
                      >
                        <span className="font-medium text-xs">
                          {translateSalesEnum(t, 'orderStatus', s.status)}
                        </span>
                        <Badge variant="secondary" className="font-mono">
                          {formatLocaleNumber(s.count, i18n.language)}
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
