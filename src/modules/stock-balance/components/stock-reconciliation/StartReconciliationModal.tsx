/**
 * Start Stock Reconciliation Modal Component
 * Feature: 007-stock-balance-engine (US8 / T057)
 */

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Scale, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatLocaleNumber } from '@/lib/i18n/format';
import { startStockReconciliationServerFn } from '../../api/stock-reconciliations.server';

interface StartReconciliationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>;
}

export function StartReconciliationModal({
  isOpen,
  onClose,
  onSuccess,
  warehouses = [],
}: StartReconciliationModalProps) {
  const { t, i18n } = useTranslation();
  const [warehouseId, setWarehouseId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setWarehouseId('');
      setNotes('');
      setErrorMessage(null);
      setSuccessMessage(null);
    }
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!warehouseId) {
      setErrorMessage(
        t('stockBalance.reconciliation.startModal.errorWarehouseRequired', 'Please select a warehouse to reconcile.')
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await startStockReconciliationServerFn({
        data: {
          warehouseId,
          notes: notes || undefined,
        },
      });

      setSuccessMessage(
        t('stockBalance.reconciliation.startModal.successInitiated', {
          number: result.reconciliationNumber,
          checked: formatLocaleNumber(result.totalItemsChecked, i18n.language),
          discrepancies: formatLocaleNumber(result.discrepantItemsCount, i18n.language),
        })
      );
      closeTimerRef.current = setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          t('stockBalance.reconciliation.startModal.errorFailed', 'Failed to start stock reconciliation.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-primary" />
            <DialogTitle>
              {t('stockBalance.reconciliation.startModal.title', 'Initiate Stock Reconciliation Audit')}
            </DialogTitle>
          </div>
          <DialogDescription>
            {t(
              'stockBalance.reconciliation.startModal.description',
              'Execute a non-locking mathematical comparison of cached balances against perpetual ledger movements.'
            )}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {errorMessage && (
            <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 text-sm rounded-md flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="audit-wh">
              {t('stockBalance.reconciliation.startModal.warehouseLabel', 'Warehouse to Audit')} *
            </Label>
            <select
              id="audit-wh"
              className="w-full h-9 px-3 rounded-md border text-sm bg-background"
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              required
            >
              <option value="">
                {t('stockBalance.reconciliation.startModal.selectWarehouse', 'Select warehouse...')}
              </option>
              {warehouses.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.name} ({wh.warehouseCode})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="audit-notes">
              {t('stockBalance.reconciliation.startModal.notesLabel', 'Audit Notes')}
            </Label>
            <Input
              id="audit-notes"
              placeholder={t(
                'stockBalance.reconciliation.startModal.notesPlaceholder',
                'e.g. End of Month Comprehensive Physical Cycle Count'
              )}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('stockBalance.reconciliation.startModal.cancel', 'Cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
              {t('stockBalance.reconciliation.startModal.submit', 'Start Audit Run')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

