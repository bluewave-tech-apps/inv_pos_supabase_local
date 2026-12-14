/**
 * Supplier Lifecycle Status Transition Dialog
 * Feature: 009-supplier-management (US1: T017)
 * @module modules/suppliers/components/list/SupplierStatusDialog
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { SupplierStatus } from '../../types/supplier.types';

interface SupplierStatusDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (toStatus: SupplierStatus, reason: string) => Promise<void>;
  supplierId: string;
  supplierName: string;
  currentStatus: SupplierStatus;
  targetStatus: SupplierStatus;
  isLoading?: boolean;
}

export const SupplierStatusDialog: React.FC<SupplierStatusDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  supplierName,
  currentStatus,
  targetStatus,
  isLoading = false,
}) => {
  const { t } = useTranslation('suppliers');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError(null);
    }
  }, [isOpen, targetStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || reason.trim().length < 5) {
      setError(t('statusDialog.reasonMinError'));
      return;
    }
    setError(null);
    try {
      await onConfirm(targetStatus, reason.trim());
      setReason('');
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error && err.message ? err.message : t('statusDialog.failedError')
      );
    }
  };

  const isSevere = targetStatus === 'BLOCKED' || targetStatus === 'SUSPENDED';
  const currentLabel = t(`enums.supplierStatus.${currentStatus}`, { defaultValue: currentStatus });
  const targetLabel = t(`enums.supplierStatus.${targetStatus}`, { defaultValue: targetStatus });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isLoading && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            {isSevere ? (
              <ShieldAlert className="h-5 w-5 text-rose-600" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            )}
            <DialogTitle>{t('statusDialog.title')}</DialogTitle>
          </div>
          <DialogDescription>
            {t('statusDialog.descriptionPrefix')}{' '}
            <span className="font-semibold text-foreground">{supplierName}</span>{' '}
            {t('statusDialog.descriptionFrom')}{' '}
            <span className="font-medium text-foreground">{currentLabel}</span>{' '}
            {t('statusDialog.descriptionTo')}{' '}
            <span className="font-semibold text-primary">{targetLabel}</span>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {error && (
            <div className="flex items-start gap-2 p-2.5 rounded-md bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 text-xs border border-rose-200 dark:border-rose-900">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('statusDialog.reasonLabel')} <span className="text-destructive">*</span>
            </label>
            <textarea
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring min-h-[90px]"
              placeholder={t('statusDialog.reasonPlaceholder')}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              required
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              {t('statusDialog.auditHint')}
            </p>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant={isSevere ? 'destructive' : 'default'}
              disabled={isLoading || reason.trim().length < 5}
            >
              {isLoading
                ? t('common.processing')
                : t('statusDialog.confirmAction', { status: targetLabel })}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

