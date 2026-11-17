/**
 * Variance Summary KPI Cards Component
 * Feature: 019-stock-count-management (T042)
 */

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Package, AlertTriangle, TrendingUp, TrendingDown, DollarSign } from 'lucide-react';
import type { VarianceLineDTO } from '../../types/stock-count.types';
import { toCountDecimal } from '../../utils/count-math';

interface VarianceSummaryCardsProps {
  variances: VarianceLineDTO[];
}

export const VarianceSummaryCards: React.FC<VarianceSummaryCardsProps> = ({ variances }) => {
  const totalItems = variances.length;
  const discrepantItems = variances.filter((v) => !toCountDecimal(v.varianceQuantity).isZero()).length;
  const recountsRequired = variances.filter((v) => v.requiresRecount).length;

  let totalSurplusVal = toCountDecimal(0);
  let totalShortageVal = toCountDecimal(0);
  let netQty = toCountDecimal(0);

  for (const v of variances) {
    const qty = toCountDecimal(v.varianceQuantity);
    const val = toCountDecimal(v.varianceValue);
    netQty = netQty.plus(qty);
    if (val.gt(0)) {
      totalSurplusVal = totalSurplusVal.plus(val);
    } else if (val.lt(0)) {
      totalShortageVal = totalShortageVal.plus(val.abs());
    }
  }

  const netVal = totalSurplusVal.minus(totalShortageVal);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      <Card className="shadow-sm">
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-xs font-medium text-muted-foreground uppercase flex items-center justify-between">
            <span>Total Checked</span>
            <Package className="w-4 h-4 text-muted-foreground" />
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className="text-2xl font-bold">{totalItems}</div>
          <p className="text-xs text-muted-foreground mt-0.5">Snapshot items</p>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-xs font-medium text-muted-foreground uppercase flex items-center justify-between">
            <span>Discrepant Lines</span>
            <AlertTriangle className={`w-4 h-4 ${discrepantItems > 0 ? 'text-amber-600' : 'text-muted-foreground'}`} />
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className={`text-2xl font-bold ${discrepantItems > 0 ? 'text-amber-600' : 'text-foreground'}`}>
            {discrepantItems}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {recountsRequired} requiring recount
          </p>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-xs font-medium text-muted-foreground uppercase flex items-center justify-between">
            <span>Surplus Value</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className="text-2xl font-bold text-emerald-600">+${totalSurplusVal.toFixed(2)}</div>
          <p className="text-xs text-muted-foreground mt-0.5">Physical over expected</p>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-xs font-medium text-muted-foreground uppercase flex items-center justify-between">
            <span>Shortage Value</span>
            <TrendingDown className="w-4 h-4 text-destructive" />
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className="text-2xl font-bold text-destructive">-${totalShortageVal.toFixed(2)}</div>
          <p className="text-xs text-muted-foreground mt-0.5">Physical under expected</p>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-xs font-medium text-muted-foreground uppercase flex items-center justify-between">
            <span>Net Financial Impact</span>
            <DollarSign className="w-4 h-4 text-primary" />
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className={`text-2xl font-bold ${netVal.gte(0) ? 'text-emerald-700' : 'text-destructive'}`}>
            {netVal.gte(0) ? `+$${netVal.toFixed(2)}` : `-$${netVal.abs().toFixed(2)}`}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">Net balance adjustment</p>
        </CardContent>
      </Card>
    </div>
  );
};
