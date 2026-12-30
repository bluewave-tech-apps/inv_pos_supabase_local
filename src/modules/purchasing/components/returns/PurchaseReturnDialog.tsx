/**
 * Purchase Return Dialog Component
 * Feature: 010-transactions-management (US6: T048)
 */

import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Undo2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface PurchaseReturnDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    purchaseReceiptId: string;
    supplierCreditNoteRef?: string;
    notes?: string;
    lines: Array<{
      purchaseReceiptLineId: string;
      quantity: string;
      reason?: string;
    }>;
  }) => Promise<void>;
}

export const PurchaseReturnDialog: React.FC<PurchaseReturnDialogProps> = ({
  isOpen,
  onClose,
  onSubmit,
}) => {
  const { t } = useTranslation('purchasing');
  const formId = useId();
  const [purchaseReceiptId, setPurchaseReceiptId] = useState('');
  const [supplierCreditNoteRef, setSupplierCreditNoteRef] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState([
    { purchaseReceiptLineId: '', quantity: '1', reason: t('returns.defaultReasonBatch') },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onSubmit({
        purchaseReceiptId,
        supplierCreditNoteRef: supplierCreditNoteRef || undefined,
        notes: notes || undefined,
        lines,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Undo2 className="h-5 w-5 text-[var(--status-amber-text)]" aria-hidden="true" />
            {t('returns.dialogTitle')}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t('returns.subtitle', 'Create and submit a purchase return against a receipt')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor={`${formId}-receiptId`} className="text-xs">
                {t('returns.purchaseReceiptIdLabel')}
              </Label>
              <Input
                id={`${formId}-receiptId`}
                type="text"
                required
                value={purchaseReceiptId}
                onChange={(e) => setPurchaseReceiptId(e.target.value)}
                placeholder={t('returns.purchaseReceiptIdPlaceholder')}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${formId}-creditRef`} className="text-xs">
                {t('returns.creditNoteRefLabel')}
              </Label>
              <Input
                id={`${formId}-creditRef`}
                type="text"
                value={supplierCreditNoteRef}
                onChange={(e) => setSupplierCreditNoteRef(e.target.value)}
                placeholder={t('returns.creditNoteRefPlaceholder')}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">
                {t('returns.returnLinesLabel')}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setLines([
                    ...lines,
                    { purchaseReceiptLineId: '', quantity: '1', reason: t('returns.defaultReasonItem') },
                  ])
                }
                className="h-8 gap-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {t('returns.addLineBtn')}
              </Button>
            </div>

            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-lg border border-border bg-surface-subtle p-2.5"
              >
                <div className="sm:col-span-4 space-y-1">
                  <Label htmlFor={`${formId}-lineId-${idx}`} className="text-xs text-muted-foreground">
                    {t('returns.receiptLineIdLabel')}
                  </Label>
                  <Input
                    id={`${formId}-lineId-${idx}`}
                    type="text"
                    required
                    value={line.purchaseReceiptLineId}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].purchaseReceiptLineId = e.target.value;
                      setLines(next);
                    }}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <Label htmlFor={`${formId}-qty-${idx}`} className="text-xs text-muted-foreground">
                    {t('returns.quantityLabel')}
                  </Label>
                  <Input
                    id={`${formId}-qty-${idx}`}
                    type="number"
                    step="0.01"
                    required
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].quantity = e.target.value;
                      setLines(next);
                    }}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="sm:col-span-4 space-y-1">
                  <Label htmlFor={`${formId}-reason-${idx}`} className="text-xs text-muted-foreground">
                    {t('returns.reasonLabel')}
                  </Label>
                  <Input
                    id={`${formId}-reason-${idx}`}
                    type="text"
                    value={line.reason}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].reason = e.target.value;
                      setLines(next);
                    }}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="sm:col-span-1 flex items-end justify-end">
                  {lines.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('common.remove', 'Remove line')}
                      onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                      className="h-8 w-8 text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <Label htmlFor={`${formId}-notes`} className="text-xs">
              {t('returns.notesLabel')}
            </Label>
            <Textarea
              id={`${formId}-notes`}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting} isLoading={isSubmitting}>
              {isSubmitting ? t('returns.submitting') : t('returns.submitReturnBtn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

