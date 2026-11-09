/**
 * Price Variance Alert Badge & Table Components
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/reports/PriceVarianceTable
 */

import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, TrendingDown, Minus, DollarSign } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import type { PriceVarianceDTO } from '../../types/purchasing.types';

export const PriceVarianceAlertBadge: React.FC<{
  variancePercent: string;
  varianceUnitAmount: string;
}> = ({ variancePercent, varianceUnitAmount }) => {
  const percentNum = Number(variancePercent);
  const unitNum = Number(varianceUnitAmount);

  if (percentNum > 0) {
    return (
      <Badge
        variant="outline"
        className="bg-red-500/10 text-red-600 border-red-300 gap-1 font-mono text-xs"
      >
        <TrendingUp className="h-3 w-3" />
        +{percentNum.toFixed(2)}% (+{unitNum.toFixed(2)})
      </Badge>
    );
  }

  if (percentNum < 0) {
    return (
      <Badge
        variant="outline"
        className="bg-emerald-500/10 text-emerald-600 border-emerald-300 gap-1 font-mono text-xs"
      >
        <TrendingDown className="h-3 w-3" />
        {percentNum.toFixed(2)}% ({unitNum.toFixed(2)})
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="text-muted-foreground gap-1 font-mono text-xs">
      <Minus className="h-3 w-3" />
      0.00%
    </Badge>
  );
};

interface PriceVarianceTableProps {
  items: PriceVarianceDTO[];
  isLoading?: boolean;
}

export const PriceVarianceTable: React.FC<PriceVarianceTableProps> = ({
  items,
  isLoading = false,
}) => {
  return (
    <div className="rounded-md border bg-card shadow-sm overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="w-32">Receipt #</TableHead>
            <TableHead className="w-32">PO #</TableHead>
            <TableHead className="min-w-[160px]">Supplier</TableHead>
            <TableHead className="min-w-[180px]">Product / Item</TableHead>
            <TableHead className="w-28 text-right">PO Price</TableHead>
            <TableHead className="w-28 text-right">Actual Price</TableHead>
            <TableHead className="w-36 text-center">Variance %</TableHead>
            <TableHead className="w-32 text-right">Total Impact</TableHead>
            <TableHead className="w-28 text-right">Date</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={9} className="h-32 text-center text-muted-foreground">
                Loading purchase price variance logs...
              </TableCell>
            </TableRow>
          ) : items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={9} className="h-32 text-center text-muted-foreground">
                <div className="flex flex-col items-center justify-center gap-2">
                  <DollarSign className="h-8 w-8 text-muted-foreground/60" />
                  <p>No price variance events recorded.</p>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            items.map((item) => (
              <TableRow key={item.id} className="hover:bg-muted/30 transition-colors">
                <TableCell className="font-mono text-sm text-primary font-medium">
                  {item.receiptNumber}
                </TableCell>
                <TableCell className="font-mono text-sm text-muted-foreground">
                  {item.poNumber}
                </TableCell>
                <TableCell className="font-medium text-foreground">{item.supplierName}</TableCell>
                <TableCell>
                  <div className="font-semibold text-foreground">{item.productName}</div>
                  <div className="text-xs text-muted-foreground">SKU: {item.sku}</div>
                </TableCell>
                <TableCell className="text-right font-mono text-sm">
                  {Number(item.poPriceBase).toFixed(2)}
                </TableCell>
                <TableCell className="text-right font-mono text-sm font-semibold">
                  {Number(item.actualPriceBase).toFixed(2)}
                </TableCell>
                <TableCell className="text-center">
                  <PriceVarianceAlertBadge
                    variancePercent={item.variancePercent}
                    varianceUnitAmount={item.varianceUnitAmount}
                  />
                </TableCell>
                <TableCell
                  className={`text-right font-mono text-sm font-bold ${
                    Number(item.varianceTotalAmount) > 0 ? 'text-red-600' : 'text-emerald-600'
                  }`}
                >
                  {Number(item.varianceTotalAmount) > 0 ? '+' : ''}
                  {Number(item.varianceTotalAmount).toFixed(2)} EGP
                </TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">
                  {item.receivedDate}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
};

