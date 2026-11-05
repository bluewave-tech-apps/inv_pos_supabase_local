/**
 * Historical Balance Reconstruction Dialog Component
 * Feature: 007-stock-balance-engine (US5 / T041)
 */

import React, { useState, useEffect } from 'react';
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
import { History, ShieldCheck, Calculator, ArrowUpRight, ArrowDownLeft, AlertCircle } from 'lucide-react';
import { reconstructHistoricalBalanceServerFn } from '../../api/inventory-ledger.server';
import { HistoricalBalanceReconstruction } from '../../types/stock-balance.types';

interface HistoricalReconstructionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialItem?: {
    inventoryItemId: string;
    warehouseId: string;
    inventoryCode?: string;
    itemName?: string;
    warehouseName?: string;
    timestamp?: string;
  } | null;
}

export function HistoricalReconstructionDialog({
  open,
  onOpenChange,
  initialItem,
}: HistoricalReconstructionDialogProps) {
  const [asOfTimestamp, setAsOfTimestamp] = useState<string>('');
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HistoricalBalanceReconstruction | null>(null);

  useEffect(() => {
    if (open && initialItem) {
      const defaultTime = initialItem.timestamp
        ? new Date(initialItem.timestamp).toISOString().slice(0, 16)
        : new Date().toISOString().slice(0, 16);
      setAsOfTimestamp(defaultTime);
      setResult(null);
      setError(null);

      // Auto-calculate on open if target provided
      handleCalculate(defaultTime);
    }
  }, [open, initialItem]);

  const handleCalculate = async (timeToUse?: string) => {
    if (!initialItem?.inventoryItemId || !initialItem?.warehouseId) return;

    const time = timeToUse || asOfTimestamp;
    if (!time) {
      setError('Please provide a valid timestamp');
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
        },
      });
      setResult(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to reconstruct historical balance');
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
            Point-in-Time Balance Reconstruction
          </DialogTitle>
          <DialogDescription>
            Audit and mathematically reconstruct exact on-hand stock from the immutable ledger as of any chronological cutoff.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-3">
          {initialItem && (
            <div className="rounded-lg border bg-muted/40 p-3 space-y-1 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Item:</span>
                <span className="font-semibold">{initialItem.itemName || initialItem.inventoryCode}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Code:</span>
                <span className="font-mono text-xs">{initialItem.inventoryCode}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Warehouse:</span>
                <span className="font-medium">{initialItem.warehouseName || `ID: ${initialItem.warehouseId}`}</span>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="cutoff-timestamp">Historical Cutoff Timestamp</Label>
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
                <Calculator className="h-4 w-4 mr-1.5" />
                {isCalculating ? 'Computing...' : 'Reconstruct'}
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
                <span className="text-sm font-medium">Reconstructed On-Hand:</span>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-bold font-mono text-primary">
                    {parseFloat(result.calculatedHistoricalOnHand).toFixed(4)}
                  </span>
                  <Badge variant="outline" className="border-emerald-500 text-emerald-600">
                    <ShieldCheck className="h-3 w-3 mr-1" />
                    Audited
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded border bg-muted/20 p-2.5">
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <ArrowUpRight className="h-3.5 w-3.5 text-emerald-600" />
                    Total Inbound (In)
                  </div>
                  <div className="text-base font-mono font-semibold text-emerald-600 mt-1">
                    +{parseFloat(result.totalQuantityIn).toFixed(4)}
                  </div>
                </div>

                <div className="rounded border bg-muted/20 p-2.5">
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <ArrowDownLeft className="h-3.5 w-3.5 text-rose-600" />
                    Total Outbound (Out)
                  </div>
                  <div className="text-base font-mono font-semibold text-rose-600 mt-1">
                    -{parseFloat(result.totalQuantityOut).toFixed(4)}
                  </div>
                </div>
              </div>

              <div className="text-xs text-muted-foreground flex justify-between pt-1">
                <span>Ledger entries analyzed: <strong>{result.ledgerEntriesAnalyzed}</strong></span>
                <span>As of: <strong>{new Date(result.asOfTimestamp).toLocaleString()}</strong></span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

