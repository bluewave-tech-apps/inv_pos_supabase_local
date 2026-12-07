/**
 * Live Stock Balance Availability Indicator for a Sales Order Line
 */

import React from 'react';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  CheckCircle2,
  Infinity as InfinityIcon,
  Loader2,
  PackageX,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { StockAvailabilityStatus } from '../../services/sales-stock-availability.service';

export interface SalesOrderLineStockBadgeProps {
  hasSelection: boolean;
  isLoading: boolean;
  isStockTracked: boolean;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
  requestedTotalForPair: string;
  lineCountForPair: number;
  uomCode: string;
  allowNegativeStock: boolean;
  allowBackorders: boolean;
  status: StockAvailabilityStatus;
  maxSettableForThisLine: number;
  onSetMax?: () => void;
}

function formatQty(raw: string): string {
  try {
    const dec = new Decimal(raw || '0');
    if (dec.isInteger()) return dec.toFixed(0);
    return dec.toFixed(4).replace(/\.?0+$/, '');
  } catch {
    return raw || '0';
  }
}

export function SalesOrderLineStockBadge({
  hasSelection,
  isLoading,
  isStockTracked,
  quantityOnHand,
  quantityReserved,
  quantityAvailable,
  requestedTotalForPair,
  lineCountForPair,
  uomCode,
  allowNegativeStock,
  allowBackorders,
  status,
  maxSettableForThisLine,
  onSetMax,
}: SalesOrderLineStockBadgeProps) {
  if (!hasSelection) {
    return (
      <div className="text-[11px] text-muted-foreground">
        Select a product and fulfillment warehouse to check live stock balance.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" />
        Checking warehouse stock balance...
      </div>
    );
  }

  if (!isStockTracked) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <Badge
          variant="secondary"
          className="gap-1 bg-slate-500/15 text-foreground/85 border-slate-500/30"
        >
          <InfinityIcon className="h-3 w-3" />
          Non-Stock Item
        </Badge>
        <span className="text-muted-foreground">
          Service / digital items do not require stock balance.
        </span>
      </div>
    );
  }

  const isBlocked = status === 'INSUFFICIENT_BLOCKED' || status === 'OUT_OF_STOCK_BLOCKED';
  const isBackorderAllowed =
    status === 'INSUFFICIENT_BACKORDER_ALLOWED' || status === 'OUT_OF_STOCK_BACKORDER_ALLOWED';

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
      {status === 'AVAILABLE' && (
        <Badge
          variant="outline"
          className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
        >
          <CheckCircle2 className="h-3 w-3" />
          In Stock
        </Badge>
      )}

      {isBackorderAllowed && (
        <Badge
          variant="outline"
          className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-400"
        >
          <AlertTriangle className="h-3 w-3" />
          {allowNegativeStock ? 'Negative Stock Allowed' : 'Backorder Allowed'}
        </Badge>
      )}

      {status === 'INSUFFICIENT_BLOCKED' && (
        <Badge variant="destructive" className="gap-1">
          <AlertTriangle className="h-3 w-3" />
          Insufficient Stock
        </Badge>
      )}

      {status === 'OUT_OF_STOCK_BLOCKED' && (
        <Badge variant="destructive" className="gap-1">
          <PackageX className="h-3 w-3" />
          Out of Stock
        </Badge>
      )}

      <div className="flex flex-wrap items-center gap-2 text-muted-foreground font-mono">
        <span>
          Avail:{' '}
          <strong className={isBlocked ? 'text-destructive' : 'text-foreground'}>
            {formatQty(quantityAvailable)} {uomCode}
          </strong>
        </span>
        <span className="text-border">•</span>
        <span>On Hand: {formatQty(quantityOnHand)}</span>
        <span className="text-border">•</span>
        <span>Reserved: {formatQty(quantityReserved)}</span>
      </div>

      {lineCountForPair > 1 && (
        <span className="text-[11px] font-medium text-amber-400">
          Combined across {lineCountForPair} lines: {formatQty(requestedTotalForPair)} {uomCode}
        </span>
      )}

      {isBlocked && maxSettableForThisLine > 0 && onSetMax && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onSetMax}
          className="h-5 px-2 text-[10px] border-destructive/40 text-destructive hover:bg-destructive/10"
        >
          Set Max ({formatQty(String(maxSettableForThisLine))})
        </Button>
      )}

      {isBlocked && !allowBackorders && !allowNegativeStock && maxSettableForThisLine <= 0 && (
        <span className="text-destructive font-medium">
          Choose another warehouse or reduce quantity.
        </span>
      )}
    </div>
  );
}
