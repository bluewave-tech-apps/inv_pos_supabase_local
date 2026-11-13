/**
 * Supplier Credit Exposure Gauge Component
 * Feature: 009-supplier-management (US3: T035)
 * @module modules/suppliers/components/profile/CreditExposureGauge
 */

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { AlertCircle, CheckCircle2, AlertTriangle, ShieldAlert } from 'lucide-react';
import type { SupplierFinancialExposureDTO } from '../../types/supplier.types';
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext';

interface CreditExposureGaugeProps {
  exposure: SupplierFinancialExposureDTO;
  currencyCode?: string;
}

export const CreditExposureGauge: React.FC<CreditExposureGaugeProps> = ({
  exposure,
  currencyCode: propCurrencyCode,
}) => {
  const companyCurrency = useCompanyCurrency();
  const currencyCode = propCurrencyCode || companyCurrency.code;
  const creditLimit = parseFloat(exposure.creditLimit) || 0;
  const openCommitments = parseFloat(exposure.totalOpenCommitments) || 0;
  const availableCredit = parseFloat(exposure.availableCredit) || 0;
  const percent = exposure.creditUtilizationPercent || 0;

  // Determine health state & colors
  let statusColor = 'bg-emerald-500';
  let badgeClass = 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400';
  let statusText = 'Normal';

  if (exposure.isCreditExceeded || percent > 100) {
    statusColor = 'bg-rose-600';
    badgeClass = 'text-rose-700 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-400';
    statusText = 'Credit Limit Exceeded';
  } else if (percent >= 85) {
    statusColor = 'bg-amber-500';
    badgeClass = 'text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400';
    statusText = 'Near Limit';
  } else if (percent >= 50) {
    statusColor = 'bg-blue-500';
    badgeClass = 'text-blue-700 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400';
    statusText = 'Moderate Utilization';
  }

  const formatMoney = (val: number) => {
    return `${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencyCode}`;
  };

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
          <span>Credit Exposure & Utilization</span>
          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${badgeClass}`}>
            {statusText}
          </span>
        </CardTitle>
        <span className="text-xs font-mono font-semibold text-muted-foreground">
          {creditLimit > 0 ? `${percent.toFixed(1)}%` : 'No Credit Facility'}
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Progress Bar / Gauge */}
        <div className="space-y-1.5">
          <div className="w-full bg-muted rounded-full h-3 overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full transition-all duration-500 ${statusColor}`}
              style={{ width: `${Math.min(percent, 100)}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>0%</span>
            <span>50%</span>
            <span>100% ({formatMoney(creditLimit)})</span>
          </div>
        </div>

        {/* Breakdown Metric Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="p-3 rounded-lg border border-border/60 bg-muted/20">
            <span className="text-[11px] text-muted-foreground block font-medium">Approved Credit Limit</span>
            <span className="text-base font-bold text-foreground font-mono">
              {formatMoney(creditLimit)}
            </span>
            <span className="text-[10px] text-muted-foreground block mt-0.5">
              Terms: {exposure.creditPeriodDays} Days
            </span>
          </div>

          <div className="p-3 rounded-lg border border-border/60 bg-muted/20">
            <span className="text-[11px] text-muted-foreground block font-medium">Open Commitments (POs)</span>
            <span className="text-base font-bold text-foreground font-mono">
              {formatMoney(openCommitments)}
            </span>
            <span className="text-[10px] text-muted-foreground block mt-0.5">
              Active purchase orders
            </span>
          </div>

          <div className="p-3 rounded-lg border border-border/60 bg-muted/20">
            <span className="text-[11px] text-muted-foreground block font-medium">Available Headroom</span>
            <span
              className={`text-base font-bold font-mono ${
                availableCredit < 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {formatMoney(availableCredit)}
            </span>
            <span className="text-[10px] text-muted-foreground block mt-0.5">
              {availableCredit < 0 ? 'Deficit / Over-limit' : 'Available for new orders'}
            </span>
          </div>
        </div>

        {/* Urgent Warning Alert if Exceeded */}
        {exposure.isCreditExceeded && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-900/50 dark:text-rose-300 text-xs">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            <div>
              <span className="font-semibold block">Credit Limit Exceeded</span>
              <span>
                Total open purchase commitments exceed the approved contractual credit ceiling.
                New purchase orders will require elevated financial managerial approval before release.
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

