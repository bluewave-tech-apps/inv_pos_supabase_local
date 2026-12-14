/**
 * Supplier Credit Exposure Gauge Component
 * Feature: 009-supplier-management (US3: T035)
 * @module modules/suppliers/components/profile/CreditExposureGauge
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { ShieldAlert } from 'lucide-react';
import type { SupplierFinancialExposureDTO } from '../../types/supplier.types';
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext';
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format';

interface CreditExposureGaugeProps {
  exposure: SupplierFinancialExposureDTO;
  currencyCode?: string;
}

export const CreditExposureGauge: React.FC<CreditExposureGaugeProps> = ({
  exposure,
  currencyCode: propCurrencyCode,
}) => {
  const { t, i18n } = useTranslation('suppliers');
  const companyCurrency = useCompanyCurrency();
  const currencyCode = propCurrencyCode || companyCurrency.code || 'EGP';
  const creditLimit = parseFloat(exposure.creditLimit) || 0;
  const openCommitments = parseFloat(exposure.totalOpenCommitments) || 0;
  const availableCredit = parseFloat(exposure.availableCredit) || 0;
  const percent = exposure.creditUtilizationPercent || 0;

  // Determine health state & colors
  let statusColor = 'bg-emerald-500';
  let badgeClass = 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400';
  let statusText = t('financials.exposure.normal');

  if (exposure.isCreditExceeded || percent > 100) {
    statusColor = 'bg-rose-600';
    badgeClass = 'text-rose-700 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-400';
    statusText = t('financials.exposure.exceeded');
  } else if (percent >= 85) {
    statusColor = 'bg-amber-500';
    badgeClass = 'text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400';
    statusText = t('financials.exposure.nearLimit');
  } else if (percent >= 50) {
    statusColor = 'bg-blue-500';
    badgeClass = 'text-blue-700 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400';
    statusText = t('financials.exposure.moderate');
  }

  const formatMoney = (val: number) =>
    formatLocaleCurrency(val, currencyCode, i18n.language);

  const formattedPercent = formatLocaleNumber(percent, i18n.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2 flex-wrap">
          <span>{t('financials.exposure.title')}</span>
          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${badgeClass}`}>
            {statusText}
          </span>
        </CardTitle>
        <span dir="ltr" className="text-xs font-mono font-semibold text-muted-foreground">
          {creditLimit > 0 ? `${formattedPercent}%` : t('financials.exposure.noFacility')}
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Progress Bar / Gauge */}
        <div className="space-y-1.5">
          <div dir="ltr" className="w-full bg-muted rounded-full h-3 overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full transition-all duration-500 ${statusColor}`}
              style={{ width: `${Math.min(Math.max(percent, 0), 100)}%` }}
            />
          </div>
          <div dir="ltr" className="flex justify-between text-[11px] text-muted-foreground">
            <span>{formatLocaleNumber(0, i18n.language)}%</span>
            <span>{formatLocaleNumber(50, i18n.language)}%</span>
            <span>
              {formatLocaleNumber(100, i18n.language)}% ({formatMoney(creditLimit)})
            </span>
          </div>
        </div>

        {/* Breakdown Metric Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="p-3 rounded-lg border border-border/60 bg-muted/20">
            <span className="text-[11px] text-muted-foreground block font-medium">
              {t('financials.exposure.approvedLimit')}
            </span>
            <span dir="ltr" className="text-base font-bold text-foreground font-mono inline-block">
              {formatMoney(creditLimit)}
            </span>
            <span className="text-[10px] text-muted-foreground block mt-0.5">
              {t('financials.exposure.termsDays', {
                days: formatLocaleNumber(exposure.creditPeriodDays, i18n.language),
              })}
            </span>
          </div>

          <div className="p-3 rounded-lg border border-border/60 bg-muted/20">
            <span className="text-[11px] text-muted-foreground block font-medium">
              {t('financials.exposure.openCommitments')}
            </span>
            <span dir="ltr" className="text-base font-bold text-foreground font-mono inline-block">
              {formatMoney(openCommitments)}
            </span>
            <span className="text-[10px] text-muted-foreground block mt-0.5">
              {t('financials.exposure.activePOs')}
            </span>
          </div>

          <div className="p-3 rounded-lg border border-border/60 bg-muted/20">
            <span className="text-[11px] text-muted-foreground block font-medium">
              {t('financials.exposure.availableCredit')}
            </span>
            <span
              dir="ltr"
              className={`text-base font-bold font-mono inline-block ${
                availableCredit < 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {formatMoney(availableCredit)}
            </span>
            <span className="text-[10px] text-muted-foreground block mt-0.5">
              {availableCredit < 0
                ? t('financials.exposure.overLimitWarning')
                : t('financials.exposure.readyForOrders')}
            </span>
          </div>
        </div>

        {/* Urgent Warning Alert if Exceeded */}
        {exposure.isCreditExceeded && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-900/50 dark:text-rose-300 text-xs">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            <div>
              <span className="font-semibold block">{t('financials.exposure.exceeded')}</span>
              <span>{t('financials.exposure.overLimitWarning')}</span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

