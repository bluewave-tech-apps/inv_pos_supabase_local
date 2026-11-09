/**
 * Purchasing Dashboard KPI Cards Component
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/dashboard/PurchasingDashboardKPICards
 */

import React from 'react';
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
            Active Purchase Orders
          </CardTitle>
          <ShoppingBag className="h-4 w-4 text-primary" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold font-mono text-foreground">
            {kpis.activeOrdersCount} orders
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Committed:{' '}
            <span className="font-semibold text-foreground">
              {Number(kpis.totalCommittedAmount).toLocaleString(undefined, {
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
            Dock Deliveries Today
          </CardTitle>
          <Truck className="h-4 w-4 text-blue-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold font-mono text-foreground">
            {kpis.receiptsTodayCount} receipts
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Total Base Units:{' '}
            <span className="font-semibold text-foreground font-mono">
              {Number(kpis.receiptsTodayUnits).toLocaleString(undefined, {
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
            On-Time Delivery Rate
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
              ? 'Excellent supplier punctuality'
              : 'Delivery delays requiring vendor follow-up'}
          </p>
        </CardContent>
      </Card>

      {/* 4. Quality & Defect Rate */}
      <Card className="shadow-sm">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Dock Damage / Defect Rate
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
                {kpis.pendingInspectionsCount} items awaiting QA inspection
              </span>
            ) : (
              'All received dock lines inspected'
            )}
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

