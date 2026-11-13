/**
 * Supplier Spend Analysis Breakdown Chart Component
 * Feature: 009-supplier-management (US10: T081)
 * @module modules/suppliers/components/reports/SupplierSpendChart
 */

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { DollarSign, TrendingUp, ShoppingBag, Building2 } from 'lucide-react';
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
  const companyCurrency = useCompanyCurrency();
  const currencyCode = propCurrencyCode || companyCurrency.code;
  const top10 = spendSummaries.slice(0, 10);
  const maxSpend = top10.length > 0 ? parseFloat(top10[0].totalSpendAmount) : 1;

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div className="space-y-1">
          <CardTitle className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            <span>Top Supplier Spend Distribution</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Ranked by approved procurement volume and order value
          </p>
        </div>
        <span className="text-xs font-mono font-medium text-muted-foreground">
          Top {top10.length} Vendors
        </span>
      </CardHeader>

      <CardContent className="space-y-4">
        {top10.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No procurement spend recorded for the selected period.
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
                      <span className="font-mono text-[11px] font-bold text-muted-foreground w-5 text-right">
                        #{idx + 1}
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
                        {item.totalPurchaseOrders} PO{item.totalPurchaseOrders === 1 ? '' : 's'}
                      </span>
                      <span className="text-xs font-bold font-mono text-foreground">
                        {spend.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                        {currencyCode}
                      </span>
                      <span className="text-[11px] font-mono font-semibold text-primary w-12 text-right">
                        {item.spendSharePercent.toFixed(1)}%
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

