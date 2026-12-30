/**
 * Live Stock Balance Availability Indicator for a Sales Order Line
 */

import React from 'react';
import Decimal from 'decimal.js';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  Infinity as InfinityIcon,
  Loader2,
  PackageX,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';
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
  const { t } = useTranslation('sales');

  if (!hasSelection) {
    return (
      <div className="text-[11px] text-muted-foreground">
        {t('orders.stockBadge.prompt')}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        {t('orders.stockBadge.checking')}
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
          {translateSalesEnum(t, 'stockAvailability', 'NOT_TRACKED')}
        </Badge>
        <span className="text-muted-foreground">
          {t('orders.stockBadge.nonStockNote')}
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
          className="gap-1 border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] text-[var(--status-emerald-text)]"
        >
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          {translateSalesEnum(t, 'stockAvailability', 'AVAILABLE')}
        </Badge>
      )}

      {isBackorderAllowed && (
        <Badge
          variant="outline"
          className="gap-1 border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]"
        >
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          {allowNegativeStock
            ? translateSalesEnum(t, 'stockAvailability', 'INSUFFICIENT_BACKORDER_ALLOWED')
            : translateSalesEnum(t, 'stockAvailability', 'OUT_OF_STOCK_BACKORDER_ALLOWED')}
        </Badge>
      )}

      {status === 'INSUFFICIENT_BLOCKED' && (
        <Badge variant="destructive" className="gap-1">
          <AlertTriangle className="h-3 w-3" />
          {translateSalesEnum(t, 'stockAvailability', 'INSUFFICIENT_BLOCKED')}
        </Badge>
      )}

      {status === 'OUT_OF_STOCK_BLOCKED' && (
        <Badge variant="destructive" className="gap-1">
          <PackageX className="h-3 w-3" />
          {translateSalesEnum(t, 'stockAvailability', 'OUT_OF_STOCK_BLOCKED')}
        </Badge>
      )}

      <div className="flex flex-wrap items-center gap-2 text-muted-foreground font-mono">
        <span>
          {t('orders.stockBadge.avail')}{' '}
          <strong className={isBlocked ? 'text-destructive' : 'text-foreground'}>
            {formatQty(quantityAvailable)} {uomCode}
          </strong>
        </span>
        <span className="text-border">•</span>
        <span>
          {t('orders.stockBadge.onHand')} {formatQty(quantityOnHand)}
        </span>
        <span className="text-border">•</span>
        <span>
          {t('orders.stockBadge.reserved')} {formatQty(quantityReserved)}
        </span>
      </div>

      {lineCountForPair > 1 && (
        <span className="text-[11px] font-medium text-[var(--status-amber-text)]">
          {t('orders.stockBadge.combinedLines', {
            count: lineCountForPair,
            qty: formatQty(requestedTotalForPair),
            uom: uomCode,
          })}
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
          {t('orders.stockBadge.setMax', { qty: formatQty(String(maxSettableForThisLine)) })}
        </Button>
      )}

      {isBlocked && !allowBackorders && !allowNegativeStock && maxSettableForThisLine <= 0 && (
        <span className="text-destructive font-medium">
          {t('orders.stockBadge.guidance')}
        </span>
      )}
    </div>
  );
}
