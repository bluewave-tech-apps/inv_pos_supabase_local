/**
 * Purchase Order Financial Summary Component
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/orders/PurchaseOrderFinancialSummary
 */

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Receipt, Tag, Percent, Calculator } from 'lucide-react';

interface PurchaseOrderFinancialSummaryProps {
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  grandTotal: string;
  currencyCode?: string;
  linesCount?: number;
}

export const PurchaseOrderFinancialSummary: React.FC<PurchaseOrderFinancialSummaryProps> = ({
  subtotal,
  discountAmount,
  taxAmount,
  grandTotal,
  currencyCode = 'EGP',
  linesCount = 0,
}) => {
  return (
    <Card className="shadow-xs border-border bg-card">
      <CardHeader className="pb-3 border-b border-border/50">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Calculator className="w-4 h-4 text-primary" />
            Financial Summary
          </CardTitle>
          <Badge variant="outline" className="text-xs">
            {linesCount} {linesCount === 1 ? 'Line Item' : 'Line Items'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-4 space-y-3 text-sm">
        <div className="flex justify-between items-center text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5" />
            Subtotal (Gross)
          </span>
          <span className="font-mono font-medium text-foreground">
            {Number(subtotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}{' '}
            {currencyCode}
          </span>
        </div>

        <div className="flex justify-between items-center text-muted-foreground">
          <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
            <Tag className="w-3.5 h-3.5" />
            Total Discounts
          </span>
          <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
            -{Number(discountAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}{' '}
            {currencyCode}
          </span>
        </div>

        <div className="flex justify-between items-center text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Percent className="w-3.5 h-3.5" />
            Egyptian VAT & Taxes
          </span>
          <span className="font-mono font-medium text-foreground">
            +{Number(taxAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}{' '}
            {currencyCode}
          </span>
        </div>

        <div className="pt-3 border-t border-border flex justify-between items-baseline">
          <span className="font-semibold text-base text-foreground">Grand Total</span>
          <span className="font-mono font-bold text-lg text-primary">
            {Number(grandTotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}{' '}
            {currencyCode}
          </span>
        </div>
      </CardContent>
    </Card>
  );
};

