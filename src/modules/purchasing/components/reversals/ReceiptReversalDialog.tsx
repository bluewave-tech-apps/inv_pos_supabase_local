/**
 * Receipt Reversal Dialog Component
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/reversals/ReceiptReversalDialog
 */

import React, { useState } from 'react';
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
import { Badge } from '@/components/ui/badge';
import { RotateCcw, AlertTriangle, ShieldAlert, CheckCircle2 } from 'lucide-react';
import type { PurchaseReceiptDTO } from '../../types/purchasing.types';

interface ReceiptReversalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  receipt: PurchaseReceiptDTO | null;
  onSubmit: (data: {
    purchaseReceiptId: string;
    reversalReason: string;
    idempotencyKey: string;
    lines: Array<{
      purchaseReceiptLineId: string;
      reversedBaseQuantity: string;
      notes?: string;
    }>;
  }) => Promise<void> | void;
  isSubmitting?: boolean;
}

export const ReceiptReversalDialog: React.FC<ReceiptReversalDialogProps> = ({
  isOpen,
  onClose,
  receipt,
  onSubmit,
  isSubmitting = false,
}) => {
  const { t } = useTranslation('purchasing');
  const [reversalReason, setReversalReason] = useState('');
  const [lineQuantities, setLineQuantities] = useState<Record<string, string>>({});

  if (!receipt) return null;

  const handleQuantityChange = (lineId: string, value: string) => {
    setLineQuantities((prev) => ({ ...prev, [lineId]: value }));
  };

  const activeReversalLines = receipt.lines
    .map((l) => ({
      purchaseReceiptLineId: l.id,
      reversedBaseQuantity: lineQuantities[l.id] || '0.0000',
    }))
    .filter((l) => Number(l.reversedBaseQuantity) > 0);

  const totalUnitsToReverse = activeReversalLines.reduce(
    (sum, l) => sum + (Number(l.reversedBaseQuantity) || 0),
    0
  );

  const isValid =
    reversalReason.trim().length >= 5 &&
    activeReversalLines.length > 0 &&
    totalUnitsToReverse > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;

    const idempotencyKey = `idemp-rev-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    await onSubmit({
      purchaseReceiptId: receipt.id,
      reversalReason: reversalReason.trim(),
      idempotencyKey,
      lines: activeReversalLines,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg text-destructive">
            <RotateCcw className="h-5 w-5" />
            {t('reversals.dialogTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('reversals.dialogDesc')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md text-xs text-destructive space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4" /> {t('reversals.availabilityTitle')}
            </div>
            <p>
              {t('reversals.availabilityDesc', { warehouse: receipt.warehouseName })}
            </p>
          </div>

          {/* Reason input */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              {t('reversals.reasonLabel')}
            </label>
            <Input
              placeholder={t('reversals.reasonPlaceholder')}
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              className="h-9 text-sm"
              required
            />
          </div>

          {/* Lines selection */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-foreground">
              {t('reversals.selectQuantitiesLabel')}
            </label>
            <div className="max-h-60 overflow-y-auto border rounded-md divide-y">
              {receipt.lines.map((line) => {
                const receivedBase = Number(line.receivedBaseQuantity);
                const currentVal = lineQuantities[line.id] ?? '0.0000';

                return (
                  <div
                    key={line.id}
                    className="p-3 flex items-center justify-between text-sm hover:bg-muted/30"
                  >
                    <div>
                      <div className="font-medium text-foreground">{line.productName}</div>
                      <div className="text-xs text-muted-foreground">
                        {t('reversals.receivedBaseMeta', { qty: receivedBase.toFixed(4) })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-blue-600"
                        onClick={() => handleQuantityChange(line.id, line.receivedBaseQuantity)}
                      >
                        {t('reversals.allBtn')}
                      </Button>
                      <Input
                        type="number"
                        min="0"
                        max={receivedBase}
                        step="any"
                        value={currentVal}
                        onChange={(e) => handleQuantityChange(line.id, e.target.value)}
                        className="h-8 w-28 text-end font-mono text-sm"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reversal summary */}
          <div className="flex justify-between items-center text-xs text-muted-foreground pt-1 border-t">
            <span>{t('reversals.totalToReverseLabel')}</span>
            <span className="font-mono font-bold text-foreground">
              {totalUnitsToReverse.toFixed(4)} {t('common.baseUnits')}
            </span>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              disabled={!isValid || isSubmitting}
              className="gap-1.5"
            >
              <RotateCcw className="h-4 w-4" />
              {isSubmitting ? t('reversals.posting') : t('reversals.postButton')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

