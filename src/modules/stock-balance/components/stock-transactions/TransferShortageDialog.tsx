/**
 * In-Transit Tracking and Shortage Resolution Dialog
 * Feature: 010-transactions-management (US7: T054)
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, Truck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatLocaleNumber } from '@/lib/i18n/format';

interface TransferShortageDialogProps {
  isOpen: boolean;
  onClose: () => void;
  investigation: {
    id: string;
    reconciliationNumber: string;
    status: string;
    lines: Array<{
      id: string;
      inventoryItemId: string;
      dispatchedQuantity: string;
      receivedQuantity: string;
      shortageQuantity: string;
      notes?: string | null;
    }>;
  } | null;
  onResolve: (payload: {
    investigationId: string;
    resolutionAction: 'WRITE_OFF_LOSS' | 'LOCATED_LATE_RECEIPT';
    resolutionNotes: string;
  }) => Promise<void>;
}

export const TransferShortageDialog: React.FC<TransferShortageDialogProps> = ({
  isOpen,
  onClose,
  investigation,
  onResolve,
}) => {
  const { t, i18n } = useTranslation();
  const [resolutionAction, setResolutionAction] = useState<'WRITE_OFF_LOSS' | 'LOCATED_LATE_RECEIPT'>(
    'LOCATED_LATE_RECEIPT'
  );
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setResolutionAction('LOCATED_LATE_RECEIPT');
      setResolutionNotes('');
      setErrorMessage(null);
    } else {
      setErrorMessage(null);
    }
  }, [isOpen, investigation?.id]);

  if (!investigation) return null;

  const fmtQty = (val: string) =>
    formatLocaleNumber(Number(val), i18n.language, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      await onResolve({
        investigationId: investigation.id,
        resolutionAction,
        resolutionNotes,
      });
      toast.success(t('stockBalance.transactions.shortageDialog.successToast', 'Shortage investigation resolved.'));
      onClose();
    } catch (err: any) {
      const msg =
        err?.message ||
        t(
          'stockBalance.transactions.shortageDialog.errorFailed',
          'Failed to resolve shortage investigation.'
        );
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            <DialogTitle>
              {t('stockBalance.transactions.shortageDialog.title', {
                number: investigation.reconciliationNumber,
              })}
            </DialogTitle>
          </div>
          <DialogDescription className="sr-only">
            {t('stockBalance.transactions.shortageDialog.summaryTitle', 'Discrepancy Summary')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {errorMessage && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-1.5 font-semibold">
              <Truck className="h-4 w-4" />
              {t('stockBalance.transactions.shortageDialog.summaryTitle', 'Discrepancy Summary')}
            </div>
            {investigation.lines.map((line) => (
              <div
                key={line.id}
                className="flex flex-wrap justify-between gap-2 border-t border-amber-500/20 pt-1.5"
              >
                <span>
                  {t('stockBalance.transactions.shortageDialog.itemRow', {
                    id: line.inventoryItemId,
                  })}
                </span>
                <span className="font-mono">
                  {t('stockBalance.transactions.shortageDialog.lineCounts', {
                    dispatched: fmtQty(line.dispatchedQuantity),
                    received: fmtQty(line.receivedQuantity),
                    shortage: fmtQty(line.shortageQuantity),
                  })}
                </span>
              </div>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="shortage-action" className="text-xs font-medium">
                {t('stockBalance.transactions.shortageDialog.actionLabel', 'Resolution Action')}
              </Label>
              <select
                id="shortage-action"
                value={resolutionAction}
                onChange={(e) =>
                  setResolutionAction(
                    e.target.value as 'WRITE_OFF_LOSS' | 'LOCATED_LATE_RECEIPT'
                  )
                }
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="LOCATED_LATE_RECEIPT">
                  {t(
                    'stockBalance.transactions.shortageDialog.actions.LOCATED_LATE_RECEIPT',
                    'Located / Late Receipt (Credit Destination Warehouse AVAILABLE)'
                  )}
                </option>
                <option value="WRITE_OFF_LOSS">
                  {t(
                    'stockBalance.transactions.shortageDialog.actions.WRITE_OFF_LOSS',
                    'Confirm In-Transit Loss Write-Off (Carrier / Shrinkage Claim)'
                  )}
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="shortage-notes" className="text-xs font-medium">
                {t(
                  'stockBalance.transactions.shortageDialog.notesLabel',
                  'Investigation Findings & Resolution Notes'
                )}
              </Label>
              <Textarea
                id="shortage-notes"
                required
                rows={3}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder={t(
                  'stockBalance.transactions.shortageDialog.notesPlaceholder',
                  'Document carrier claim reference or late arrival inspection...'
                )}
                className="text-sm"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                {t('stockBalance.transactions.shortageDialog.cancel', 'Cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 me-1.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 me-1.5" />
                )}
                {isSubmitting
                  ? t('stockBalance.transactions.shortageDialog.submitting', 'Resolving...')
                  : t('stockBalance.transactions.shortageDialog.submit', 'Resolve Investigation')}
              </Button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
};

