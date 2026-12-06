/**
 * Receipt Posting Confirmation Dialog & Ledger Movement Preview
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/receiving/ReceiptPostingConfirmationDialog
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
import { Badge } from '@/components/ui/badge';
import {
  ShieldAlert,
  ArrowRight,
  Database,
  CheckCircle2,
  Lock,
  Warehouse,
  Boxes,
} from 'lucide-react';
import type { PurchaseReceiptDTO } from '../../types/purchasing.types';

interface ReceiptPostingConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  receipt: PurchaseReceiptDTO | null;
  onConfirm: (idempotencyKey: string) => Promise<void> | void;
  isPosting?: boolean;
}

export const ReceiptPostingConfirmationDialog: React.FC<
  ReceiptPostingConfirmationDialogProps
> = ({ isOpen, onClose, receipt, onConfirm, isPosting = false }) => {
  const { t } = useTranslation('purchasing');
  const [idempotencyKey] = useState<string>(
    () => `idemp-post-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
  );

  if (!receipt) return null;

  const totalAccepted = receipt.lines.reduce(
    (sum, l) => sum + (Number(l.acceptedBaseQuantity) || 0),
    0
  );
  const totalDamagedStock = receipt.lines.reduce(
    (sum, l) => sum + (Number(l.damagedStockBaseQuantity) || 0),
    0
  );
  const totalQuarantine = receipt.lines.reduce(
    (sum, l) => sum + (Number(l.quarantineBaseQuantity) || 0),
    0
  );
  const totalRejectedScrap = receipt.lines.reduce(
    (sum, l) =>
      sum +
      (Number(l.damagedRejectedBaseQuantity) || 0) +
      (Number(l.rejectedBaseQuantity) || 0),
    0
  );

  const handlePost = async () => {
    await onConfirm(idempotencyKey);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Lock className="h-5 w-5 text-emerald-600" />
            {t('receipts.postDialogTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('receipts.postDialogDesc')}
          </DialogDescription>
        </DialogHeader>

        {/* Warning callout */}
        <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-md text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <div>
            <span className="font-semibold">{t('receipts.immutabilityLabel')}</span>{' '}
            {t('receipts.immutabilityDesc')}
          </div>
        </div>

        {/* Ledger Movement Preview */}
        <div className="space-y-3 py-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5" /> {t('receipts.ledgerPreviewTitle')}
          </h4>

          <div className="space-y-2 text-sm bg-muted/40 p-3 rounded-lg border">
            <div className="flex justify-between items-center pb-2 border-b">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Warehouse className="h-3.5 w-3.5" /> {t('receipts.destinationWarehouseLabel')}
              </span>
              <span className="font-semibold text-foreground">{receipt.warehouseName}</span>
            </div>

            <div className="space-y-2 pt-1">
              {/* Accepted Stock */}
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className="bg-emerald-500/10 text-emerald-600 border-emerald-300 text-xs"
                  >
                    {t('receipts.bucketAvailableBadge')}
                  </Badge>
                  <span className="text-xs text-muted-foreground">{t('receipts.bucketPrimeStock')}</span>
                </div>
                <span className="font-mono font-bold text-emerald-600">
                  +{totalAccepted.toFixed(4)} {t('common.units')}
                </span>
              </div>

              {/* Damaged Stock */}
              {totalDamagedStock > 0 && (
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className="bg-amber-500/10 text-amber-600 border-amber-300 text-xs"
                    >
                      {t('receipts.bucketDamagedBadge')}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{t('receipts.bucketDamagedSalvage')}</span>
                  </div>
                  <span className="font-mono font-bold text-amber-600">
                    +{totalDamagedStock.toFixed(4)} {t('common.units')}
                  </span>
                </div>
              )}

              {/* Quarantine Hold */}
              {totalQuarantine > 0 && (
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className="bg-purple-500/10 text-purple-600 border-purple-300 text-xs"
                    >
                      {t('receipts.bucketQuarantineBadge')}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{t('receipts.bucketPendingLab')}</span>
                  </div>
                  <span className="font-mono font-bold text-purple-600">
                    +{totalQuarantine.toFixed(4)} {t('common.units')}
                  </span>
                </div>
              )}

              {/* Rejected / Scrap */}
              {totalRejectedScrap > 0 && (
                <div className="flex justify-between items-center pt-1 border-t text-muted-foreground">
                  <span className="text-xs flex items-center gap-1">
                    <Boxes className="h-3 w-3" /> {t('receipts.excludedScrapLabel')}
                  </span>
                  <span className="font-mono text-xs">{totalRejectedScrap.toFixed(4)} {t('common.units')}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isPosting}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handlePost}
            disabled={isPosting}
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
          >
            <CheckCircle2 className="h-4 w-4" />
            {isPosting ? t('receipts.postingButton') : t('receipts.confirmPostButton')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

