/**
 * Purchasing Dashboard KPI Cards Component
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/dashboard/PurchasingDashboardKPICards
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '@/lib/i18n/format';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  ShoppingBag,
  Truck,
  ShieldAlert,
  Clock,
  TrendingDown,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import type { PurchasingDashboardKPIs } from '../../services/purchasing-reports.service';

interface PurchasingDashboardKPICardsProps {
  kpis: PurchasingDashboardKPIs | null;
  isLoading?: boolean;
}

export const PurchasingDashboardKPICards: React.FC<PurchasingDashboardKPICardsProps> = ({
  kpis,
  isLoading = false,
}) => {
  const { t, i18n } = useTranslation('purchasing');
  if (isLoading || !kpis) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i} className="animate-pulse h-28 bg-muted/40" />
        ))}
      </div>
    );
  }

  const onTimeRate = Number(kpis.onTimeDeliveryRate);
  const damageRate = Number(kpis.overallDamageRate);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 1. Active Purchase Orders */}
      <Card className="shadow-sm">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('dashboard.kpiActiveOrders')}
          </CardTitle>
          <ShoppingBag className="h-4 w-4 text-primary" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold font-mono text-foreground">
            {t('dashboard.kpiOrdersCount', { count: kpis.activeOrdersCount })}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('dashboard.kpiCommitted')}{' '}
            <span className="font-semibold text-foreground">
              {formatLocaleNumber(kpis.totalCommittedAmount, i18n.language, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              EGP
            </span>
          </p>
        </CardContent>
      </Card>

      {/* 2. Received Today */}
      <Card className="shadow-sm">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('dashboard.kpiDeliveriesToday')}
          </CardTitle>
          <Truck className="h-4 w-4 text-blue-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold font-mono text-foreground">
            {t('dashboard.kpiReceiptsCount', { count: kpis.receiptsTodayCount })}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('dashboard.kpiTotalBaseUnits')}{' '}
            <span className="font-semibold text-foreground font-mono">
              {formatLocaleNumber(kpis.receiptsTodayUnits, i18n.language, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 4,
              })}
            </span>
          </p>
        </CardContent>
      </Card>

      {/* 3. On-Time Delivery Rate */}
      <Card className="shadow-sm">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('dashboard.kpiOnTimeRate')}
          </CardTitle>
          <Clock className="h-4 w-4 text-emerald-600" />
        </CardHeader>
        <CardContent>
          <div
            className={`text-2xl font-bold font-mono ${
              onTimeRate >= 90
                ? 'text-emerald-600'
                : onTimeRate >= 75
                ? 'text-amber-600'
                : 'text-destructive'
            }`}
          >
            {kpis.onTimeDeliveryRate}%
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {onTimeRate >= 90
              ? t('dashboard.kpiOnTimeGood')
              : t('dashboard.kpiOnTimeWarn')}
          </p>
        </CardContent>
      </Card>

      {/* 4. Quality & Defect Rate */}
      <Card className="shadow-sm">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('dashboard.kpiDamageRate')}
          </CardTitle>
          <ShieldAlert className="h-4 w-4 text-amber-500" />
        </CardHeader>
        <CardContent>
          <div
            className={`text-2xl font-bold font-mono ${
              damageRate <= 2
                ? 'text-emerald-600'
                : damageRate <= 5
                ? 'text-amber-600'
                : 'text-destructive'
            }`}
          >
            {kpis.overallDamageRate}%
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {kpis.pendingInspectionsCount > 0 ? (
              <span className="text-amber-600 font-medium">
                {t('dashboard.kpiPendingQa', { count: kpis.pendingInspectionsCount })}
              </span>
            ) : (
              t('dashboard.kpiAllInspected')
            )}
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

