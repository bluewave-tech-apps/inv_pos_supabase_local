/**
 * Searchable Transfer Dispatch Order Combobox
 * Feature: 007-stock-balance-engine
 *
 * Lists pending / partially-received POSTED TRANSFER_DISPATCH documents
 * with origin -> destination route, reference #, and remaining in-transit balance.
 */

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Check,
  ChevronsUpDown,
  Loader2,
  PackageOpen,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { formatLocaleNumber } from '@/lib/i18n/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { listPendingTransferDispatchesServerFn } from '../../api/stock-transactions.server';
import type { TransferDispatchOrderDetailDTO } from '../../types/stock-balance.types';

export interface TransferDispatchComboboxProps {
  value?: string;
  onChange: (dispatchId: string, dispatch?: TransferDispatchOrderDetailDTO) => void;
  destinationWarehouseId?: string;
  includeCompleted?: boolean;
  disabled?: boolean;
  error?: boolean;
  placeholder?: string;
  id?: string;
  className?: string;
  triggerClassName?: string;
}

function formatQty(val: string, language?: string): string {
  const num = parseFloat(val);
  if (!Number.isFinite(num)) return formatLocaleNumber(0, language);
  return formatLocaleNumber(num, language, { maximumFractionDigits: 4 });
}

export function TransferDispatchCombobox({
  value,
  onChange,
  destinationWarehouseId,
  includeCompleted = false,
  disabled = false,
  error = false,
  placeholder,
  id,
  className,
  triggerClassName,
}: TransferDispatchComboboxProps) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const resolvedPlaceholder =
    placeholder ?? t('stockBalance.comboboxes.selectDispatch', 'Select pending transfer dispatch...');

  const { data: dispatches = [], isLoading } = useQuery<TransferDispatchOrderDetailDTO[]>({
    queryKey: [
      'pending-transfer-dispatches',
      destinationWarehouseId || 'ALL',
      includeCompleted,
    ],
    queryFn: () =>
      listPendingTransferDispatchesServerFn({
        data: {
          destinationWarehouseId: destinationWarehouseId || undefined,
          includeCompleted,
          limit: 50,
        },
      }),
    staleTime: 15_000,
  });

  const filteredDispatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return dispatches;
    return dispatches.filter(
      (d) =>
        d.transactionNumber.toLowerCase().includes(q) ||
        (d.referenceId && d.referenceId.toLowerCase().includes(q)) ||
        d.originWarehouse.name.toLowerCase().includes(q) ||
        d.originWarehouse.warehouseCode.toLowerCase().includes(q) ||
        d.destinationWarehouse.name.toLowerCase().includes(q) ||
        d.destinationWarehouse.warehouseCode.toLowerCase().includes(q) ||
        d.lines.some(
          (l) =>
            l.inventoryCode.toLowerCase().includes(q) ||
            l.itemName.toLowerCase().includes(q) ||
            (l.sku && l.sku.toLowerCase().includes(q))
        )
    );
  }, [dispatches, searchTerm]);

  const selectedDispatch = useMemo(
    () => dispatches.find((d) => d.id === value || d.transactionNumber === value) ?? null,
    [dispatches, value]
  );

  const handleSelect = (d: TransferDispatchOrderDetailDTO) => {
    onChange(d.id, d);
    setOpen(false);
  };

  return (
    <div className={cn('relative w-full', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              'w-full justify-between font-normal text-start h-9 px-3 text-xs bg-background border transition-colors',
              error
                ? 'border-destructive ring-1 ring-destructive focus:ring-destructive'
                : 'border-input hover:border-slate-400 dark:hover:border-border-strong',
              !selectedDispatch && 'text-muted-foreground',
              triggerClassName
            )}
          >
            <span className="truncate flex-1 pe-2 flex items-center gap-2">
              <Truck className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
              {selectedDispatch ? (
                <span className="truncate flex items-center gap-1.5 font-medium text-foreground">
                  <Badge variant="outline" className="font-mono text-[10px] px-1.5 h-5 shrink-0">
                    {selectedDispatch.transactionNumber}
                  </Badge>
                  <span className="truncate text-muted-foreground">
                    {selectedDispatch.originWarehouse.warehouseCode} →{' '}
                    {selectedDispatch.destinationWarehouse.warehouseCode}
                  </span>
                  <Badge
                    variant={
                      selectedDispatch.receiptStatus === 'PARTIALLY_RECEIVED'
                        ? 'warning'
                        : selectedDispatch.receiptStatus === 'FULLY_RECEIVED'
                          ? 'success'
                          : selectedDispatch.receiptStatus === 'RETURNED_TO_SOURCE'
                            ? 'secondary'
                            : 'info'
                    }
                    className="h-4 px-1.5 text-[10px] font-mono shrink-0"
                  >
                    {selectedDispatch.receiptStatus === 'RETURNED_TO_SOURCE'
                      ? t('stockBalance.comboboxes.returnedToSource', 'Returned to Source')
                      : t('stockBalance.comboboxes.inTransitUnits', {
                          qty: formatQty(
                            selectedDispatch.totalRemainingInTransitQty,
                            i18n.language
                          ),
                        })}
                  </Badge>
                </span>
              ) : (
                <span className="truncate">{resolvedPlaceholder}</span>
              )}
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 opacity-50 shrink-0" />
          </Button>
        </PopoverTrigger>

        <PopoverContent
          className="w-[460px] max-w-[95vw] p-0 shadow-xl border border-border bg-popover rounded-lg overflow-hidden"
          align="start"
        >
          <div className="flex items-center px-3 py-2 border-b border-border bg-muted/20">
            <Search className="w-4 h-4 text-muted-foreground shrink-0 me-2" />
            <input
              type="text"
              className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
              placeholder={t(
                'stockBalance.comboboxes.searchDispatch',
                'Search dispatch #, ref #, warehouse, or item SKU...'
              )}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoFocus
            />
            {searchTerm ? (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="p-1 rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                title={t('stockBalance.comboboxes.clearSearch', 'Clear search')}
                aria-label={t('stockBalance.comboboxes.clearSearch', 'Clear search')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : isLoading ? (
              <Loader2 className="w-3.5 h-3.5 text-muted-foreground animate-spin" />
            ) : null}
          </div>

          <div className="max-h-[300px] overflow-y-auto p-1.5 space-y-1">
            {isLoading && dispatches.length === 0 ? (
              <div className="flex items-center justify-center p-6 text-xs text-muted-foreground gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span>
                  {t(
                    'stockBalance.comboboxes.loadingDispatches',
                    'Loading transfer dispatch orders...'
                  )}
                </span>
              </div>
            ) : filteredDispatches.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground flex flex-col items-center gap-1.5">
                <PackageOpen className="w-5 h-5 text-muted-foreground/60" />
                <span>
                  {t('stockBalance.comboboxes.noDispatches', 'No pending transfer dispatches found.')}
                </span>
              </div>
            ) : (
              filteredDispatches.map((d) => {
                const isSelected = d.id === selectedDispatch?.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleSelect(d)}
                    className={cn(
                      'w-full px-2.5 py-2 text-start text-xs rounded-md transition-colors border',
                      isSelected
                        ? 'bg-primary/10 border-primary/40 text-foreground'
                        : 'border-transparent hover:bg-muted/70 text-foreground'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Check
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            isSelected ? 'opacity-100 text-primary' : 'opacity-0'
                          )}
                        />
                        <span className="font-mono font-semibold">{d.transactionNumber}</span>
                        {d.referenceId && (
                          <Badge variant="secondary" className="h-4 px-1 text-[10px] font-mono">
                            {t('stockBalance.comboboxes.refPrefix', { ref: d.referenceId })}
                          </Badge>
                        )}
                      </div>
                      <Badge
                        variant={
                          d.receiptStatus === 'PARTIALLY_RECEIVED'
                            ? 'warning'
                            : d.receiptStatus === 'FULLY_RECEIVED'
                              ? 'success'
                              : d.receiptStatus === 'RETURNED_TO_SOURCE'
                                ? 'secondary'
                                : 'info'
                        }
                        className="h-4 px-1.5 text-[10px] font-mono shrink-0"
                      >
                        {d.receiptStatus === 'PARTIALLY_RECEIVED'
                          ? t('stockBalance.comboboxes.partialBadge', 'Partial')
                          : d.receiptStatus === 'FULLY_RECEIVED'
                            ? t('stockBalance.comboboxes.receivedBadge', 'Received')
                            : d.receiptStatus === 'RETURNED_TO_SOURCE'
                              ? t('stockBalance.comboboxes.returnedBadge', 'Returned')
                              : t('stockBalance.comboboxes.pendingBadge', 'Pending')}
                      </Badge>
                    </div>

                    <div className="mt-1 ps-5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1 truncate">
                        <span className="font-medium text-foreground/80">
                          {d.originWarehouse.name}
                        </span>
                        <ArrowRight className="w-3 h-3 shrink-0 rtl:rotate-180" />
                        <span className="font-medium text-foreground/80">
                          {d.destinationWarehouse.name}
                        </span>
                      </span>
                      <span className="font-mono shrink-0">
                        {t('stockBalance.comboboxes.inTransitSummary', {
                          remaining: formatQty(d.totalRemainingInTransitQty, i18n.language),
                          total: formatQty(d.totalDispatchedQty, i18n.language),
                          count: formatLocaleNumber(d.lines.length, i18n.language),
                        })}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
