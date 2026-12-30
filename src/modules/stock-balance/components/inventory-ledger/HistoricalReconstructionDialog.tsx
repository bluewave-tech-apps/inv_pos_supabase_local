/**
 * Historical Balance Reconstruction Dialog Component
 * Feature: 007-stock-balance-engine (US5 / T041)
 */

import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  History,
  ShieldCheck,
  Calculator,
  ArrowUpRight,
  ArrowDownLeft,
  AlertCircle,
} from 'lucide-react';
import { reconstructHistoricalBalanceServerFn } from '../../api/inventory-ledger.server';
import { formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format';
import type { HistoricalBalanceReconstruction } from '../../types/stock-balance.types';
import type { HistoricalAuditTarget } from '../../stores/stock-ledger-store';

function toLocalDateTimeInputValue(input?: string | Date | null): string {
  const d = input ? new Date(input) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface HistoricalReconstructionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialItem?: HistoricalAuditTarget | null;
}

export function HistoricalReconstructionDialog({
  open,
  onOpenChange,
  initialItem,
}: HistoricalReconstructionDialogProps) {
  const { t, i18n } = useTranslation();
  const [asOfTimestamp, setAsOfTimestamp] = useState<string>('');
  const [matchExactDimensions, setMatchExactDimensions] = useState<boolean>(true);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HistoricalBalanceReconstruction | null>(null);

  const hasSubDimensions = Boolean(
    initialItem?.locationId || initialItem?.batchId || initialItem?.stockStatus
  );

  useEffect(() => {
    if (open && initialItem) {
      const defaultTime = toLocalDateTimeInputValue(initialItem.timestamp);
      setAsOfTimestamp(defaultTime);
      setResult(null);
      setError(null);
      const exact = Boolean(
        initialItem.locationId || initialItem.batchId || initialItem.stockStatus
      );
      setMatchExactDimensions(exact);
      handleCalculate(defaultTime, exact);
    }
  }, [open, initialItem]);

  const handleCalculate = async (timeToUse?: string, exactOverride?: boolean) => {
    if (!initialItem?.inventoryItemId || !initialItem?.warehouseId) return;

    const time = timeToUse || asOfTimestamp;
    const useExact = exactOverride ?? matchExactDimensions;
    if (!time) {
      setError(
        t('stockBalance.ledger.reconstruction.invalidTimestamp', 'Please provide a valid timestamp')
      );
      return;
    }

    setIsCalculating(true);
    setError(null);

    try {
      const res = await reconstructHistoricalBalanceServerFn({
        data: {
          inventoryItemId: initialItem.inventoryItemId,
          warehouseId: initialItem.warehouseId,
          asOfTimestamp: new Date(time).toISOString(),
          ...(useExact && initialItem.locationId ? { locationId: initialItem.locationId } : {}),
          ...(useExact && initialItem.batchId ? { batchId: initialItem.batchId } : {}),
          ...(useExact && initialItem.stockStatus ? { stockStatus: initialItem.stockStatus } : {}),
        },
      });
      setResult(res);
    } catch (err: any) {
      setError(
        err?.message ||
          t(
            'stockBalance.ledger.reconstruction.errorFailed',
            'Failed to reconstruct point-in-time inventory balances.'
          )
      );
    } finally {
      setIsCalculating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            {t('inventory.movementsPage.reconstruct.title', 'Point-in-Time Balance Reconstruction')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'inventory.movementsPage.reconstruct.subtitle',
              'Audit and mathematically reconstruct exact on-hand stock from the immutable ledger as of any chronological cutoff.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-3">
          {initialItem && (
            <div className="rounded-lg border bg-muted/40 p-3 space-y-1 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">
                  {t('inventory.movementsPage.reconstruct.item', 'Item')}:
                </span>
                <span className="font-semibold">
                  {initialItem.itemName || initialItem.inventoryCode}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">
                  {t('inventory.movementsPage.reconstruct.code', 'Code')}:
                </span>
                <span className="font-mono text-xs">{initialItem.inventoryCode}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">
                  {t('inventory.movementsPage.warehouse', 'Warehouse')}:
                </span>
                <span className="font-medium">
                  {initialItem.warehouseName ||
                    t('stockBalance.ledger.reconstruction.warehouseFallbackId', {
                      id: initialItem.warehouseId,
                    })}
                </span>
              </div>
              {hasSubDimensions && (
                <div className="flex items-center justify-between pt-2 border-t text-xs">
                  <span className="text-muted-foreground">
                    {t('inventory.movementsPage.reconstruct.scopeLabel', 'Scope Mode')}:
                  </span>
                  <div className="inline-flex rounded border bg-background p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMatchExactDimensions(true);
                        handleCalculate(asOfTimestamp, true);
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] ${
                        matchExactDimensions ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      {t('inventory.movementsPage.reconstruct.exactDimension', 'Exact Row Dimension')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMatchExactDimensions(false);
                        handleCalculate(asOfTimestamp, false);
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] ${
                        !matchExactDimensions ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      {t('inventory.movementsPage.reconstruct.allWarehouse', 'All Warehouse Total')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="cutoff-timestamp">
              {t('inventory.movementsPage.reconstruct.cutoff', 'Historical Cutoff Timestamp')}
            </Label>
            <div className="flex gap-2">
              <Input
                id="cutoff-timestamp"
                type="datetime-local"
                value={asOfTimestamp}
                onChange={(e) => setAsOfTimestamp(e.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                disabled={isCalculating}
                onClick={() => handleCalculate()}
              >
                <Calculator className="h-4 w-4 me-1.5" />
                {isCalculating
                  ? t('inventory.movementsPage.reconstruct.computing', 'Computing...')
                  : t('inventory.movementsPage.reconstruct.action', 'Reconstruct')}
              </Button>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 text-sm text-rose-600 bg-rose-50 dark:bg-rose-950/50 rounded-md border border-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="rounded-lg border p-4 space-y-3 bg-card shadow-sm">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-sm font-medium">
                  {t('inventory.movementsPage.reconstruct.resultTitle', 'Reconstructed On-Hand')}:
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-bold font-mono text-primary">
                    {formatLocaleNumber(parseFloat(result.calculatedHistoricalOnHand), i18n.language, {
                      minimumFractionDigits: 4,
                      maximumFractionDigits: 4,
                    })}
                  </span>
                  <Badge variant="outline" className="border-emerald-500 text-emerald-600">
                    <ShieldCheck className="h-3 w-3 me-1" />
                    {t('inventory.movementsPage.reconstruct.audited', 'Audited')}
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded border bg-muted/20 p-2.5">
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <ArrowUpRight className="h-3.5 w-3.5 text-emerald-600" />
                    {t('inventory.movementsPage.reconstruct.totalIn', 'Total Inbound (In)')}
                  </div>
                  <div className="text-base font-mono font-semibold text-emerald-600 mt-1">
                    +
                    {formatLocaleNumber(parseFloat(result.totalQuantityIn), i18n.language, {
                      minimumFractionDigits: 4,
                      maximumFractionDigits: 4,
                    })}
                  </div>
                </div>

                <div className="rounded border bg-muted/20 p-2.5">
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <ArrowDownLeft className="h-3.5 w-3.5 text-rose-600" />
                    {t('inventory.movementsPage.reconstruct.totalOut', 'Total Outbound (Out)')}
                  </div>
                  <div className="text-base font-mono font-semibold text-rose-600 mt-1">
                    -
                    {formatLocaleNumber(parseFloat(result.totalQuantityOut), i18n.language, {
                      minimumFractionDigits: 4,
                      maximumFractionDigits: 4,
                    })}
                  </div>
                </div>
              </div>

              <div className="text-xs text-muted-foreground flex justify-between pt-1">
                <span>
                  {t('inventory.movementsPage.reconstruct.analyzed', 'Ledger entries analyzed')}:{' '}
                  <strong>{formatLocaleNumber(result.ledgerEntriesAnalyzed, i18n.language)}</strong>
                </span>
                <span>
                  {t('inventory.movementsPage.reconstruct.asOf', 'As of')}:{' '}
                  <strong>{formatLocaleDateTime(result.asOfTimestamp, i18n.language)}</strong>
                </span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.close', 'Close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
