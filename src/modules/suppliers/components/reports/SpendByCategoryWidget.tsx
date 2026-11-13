/**
 * Spend By Product Category Breakdown Widget
 * Feature: 009-supplier-management (US10: T081)
 * @module modules/suppliers/components/reports/SpendByCategoryWidget
 */

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { PieChart, Layers } from 'lucide-react';
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext';

interface SpendByCategoryWidgetProps {
  spendByCategory: Array<{
    categoryName: string;
    spendAmount: string;
    percent: number;
  }>;
  currencyCode?: string;
}

const CATEGORY_COLORS = [
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-blue-500',
  'bg-amber-500',
  'bg-purple-500',
  'bg-rose-500',
  'bg-cyan-500',
  'bg-teal-500',
];

export const SpendByCategoryWidget: React.FC<SpendByCategoryWidgetProps> = ({
  spendByCategory,
  currencyCode: propCurrencyCode,
}) => {
  const companyCurrency = useCompanyCurrency();
  const currencyCode = propCurrencyCode || companyCurrency.code;
  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div className="space-y-1">
          <CardTitle className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
            <PieChart className="h-4 w-4 text-primary" />
            <span>Procurement by Category</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Spend concentration across supplier categories
          </p>
        </div>
        <span className="text-xs font-mono font-medium text-muted-foreground">
          {spendByCategory.length} Categories
        </span>
      </CardHeader>

      <CardContent className="space-y-4">
        {spendByCategory.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No category spend data available.
          </div>
        ) : (
          <div className="space-y-3">
            {spendByCategory.map((cat, idx) => {
              const amount = parseFloat(cat.spendAmount) || 0;
              const color = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];

              return (
                <div key={cat.categoryName} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className={`w-2.5 h-2.5 rounded-full ${color}`} />
                      <span className="font-medium text-foreground">{cat.categoryName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-foreground">
                        {amount.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{' '}
                        {currencyCode}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground w-11 text-right">
                        ({cat.percent.toFixed(1)}%)
                      </span>
                    </div>
                  </div>

                  <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full ${color} rounded-full transition-all duration-300`}
                      style={{ width: `${Math.min(100, Math.max(0, cat.percent))}%` }}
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

