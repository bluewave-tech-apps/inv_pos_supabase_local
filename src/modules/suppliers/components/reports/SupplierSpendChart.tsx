/**
 * Supplier Spend Analysis Breakdown Chart Component
 * Feature: 009-supplier-management (US10: T081)
 * @module modules/suppliers/components/reports/SupplierSpendChart
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { TrendingUp } from 'lucide-react';
import type { SupplierSpendSummaryDTO } from '../../types/supplier.types';
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext';

interface SupplierSpendChartProps {
  spendSummaries: SupplierSpendSummaryDTO[];
  currencyCode?: string;
}

export const SupplierSpendChart: React.FC<SupplierSpendChartProps> = ({
  spendSummaries,
  currencyCode: propCurrencyCode,
}) => {
  const { t, i18n } = useTranslation('suppliers');
  const companyCurrency = useCompanyCurrency();
  const currencyCode = propCurrencyCode || companyCurrency.code || 'EGP';
  const top10 = spendSummaries.slice(0, 10);
  const maxSpend = top10.length > 0 ? parseFloat(top10[0].totalSpendAmount) : 1;

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div className="space-y-1">
          <CardTitle className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            <span>{t('reports.spendChart.title')}</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {t('reports.spendChart.subtitle')}
          </p>
        </div>
        <span className="text-xs font-mono font-medium text-muted-foreground">
          {t('reports.spendChart.topCount', {
            count: formatLocaleNumber(top10.length, i18n.language),
          })}
        </span>
      </CardHeader>

      <CardContent className="space-y-4">
        {top10.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            {t('reports.spendChart.empty')}
          </div>
        ) : (
          <div className="space-y-3.5">
            {top10.map((item, idx) => {
              const spend = parseFloat(item.totalSpendAmount) || 0;
              const barWidth = maxSpend > 0 ? Math.min(100, Math.max(5, (spend / maxSpend) * 100)) : 0;

              return (
                <div key={item.supplierId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 truncate max-w-[65%]">
                      <span className="font-mono text-[11px] font-bold text-muted-foreground w-5 text-end">
                        #{formatLocaleNumber(idx + 1, i18n.language)}
                      </span>
                      <span className="font-medium text-foreground truncate">
                        {item.supplierName}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        ({item.supplierCode})
                      </span>
                      {item.categoryName && (
                        <span className="hidden sm:inline-block text-[10px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground">
                          {item.categoryName}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[11px] text-muted-foreground hidden md:inline">
                        {t('reports.spendChart.poCount', {
                          count: formatLocaleNumber(item.totalPurchaseOrders, i18n.language),
                        })}
                      </span>
                      <span className="text-xs font-bold font-mono text-foreground" dir="ltr">
                        {formatLocaleCurrency(
                          spend,
                          i18n.language,
                          item.currencyCode || currencyCode
                        )}
                      </span>
                      <span className="text-[11px] font-mono font-semibold text-primary w-12 text-end">
                        {formatLocaleNumber(item.spendSharePercent, i18n.language, {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}
                        %
                      </span>
                    </div>
                  </div>

                  {/* Visual Spend Bar */}
                  <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-300"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

