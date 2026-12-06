/**
 * Purchase Return Dialog Component
 * Feature: 010-transactions-management (US6: T048)
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Undo2, Plus, Trash2 } from 'lucide-react';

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
  const [purchaseReceiptId, setPurchaseReceiptId] = useState('');
  const [supplierCreditNoteRef, setSupplierCreditNoteRef] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState([
    { purchaseReceiptLineId: '', quantity: '1', reason: t('returns.defaultReasonBatch') },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-xl rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <Undo2 className="h-5 w-5 text-amber-600" />
            <h3 className="text-lg font-bold text-slate-900">{t('returns.dialogTitle')}</h3>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-slate-500 hover:text-slate-800">
            {t('common.close')}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                {t('returns.purchaseReceiptIdLabel')}
              </label>
              <input
                type="text"
                required
                value={purchaseReceiptId}
                onChange={(e) => setPurchaseReceiptId(e.target.value)}
                placeholder={t('returns.purchaseReceiptIdPlaceholder')}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                {t('returns.creditNoteRefLabel')}
              </label>
              <input
                type="text"
                value={supplierCreditNoteRef}
                onChange={(e) => setSupplierCreditNoteRef(e.target.value)}
                placeholder={t('returns.creditNoteRefPlaceholder')}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-muted-foreground">{t('returns.returnLinesLabel')}</span>
              <button
                type="button"
                onClick={() =>
                  setLines([
                    ...lines,
                    { purchaseReceiptLineId: '', quantity: '1', reason: t('returns.defaultReasonItem') },
                  ])
                }
                className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <Plus className="h-3.5 w-3.5" /> {t('returns.addLineBtn')}
              </button>
            </div>

            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 rounded-lg border p-2.5">
                <div className="col-span-4">
                  <label className="block text-[11px] text-muted-foreground">{t('returns.receiptLineIdLabel')}</label>
                  <input
                    type="text"
                    required
                    value={line.purchaseReceiptLineId}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].purchaseReceiptLineId = e.target.value;
                      setLines(next);
                    }}
                    className="mt-0.5 w-full rounded border px-2 py-1 text-xs"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] text-muted-foreground">{t('returns.quantityLabel')}</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].quantity = e.target.value;
                      setLines(next);
                    }}
                    className="mt-0.5 w-full rounded border px-2 py-1 text-xs"
                  />
                </div>
                <div className="col-span-4">
                  <label className="block text-[11px] text-muted-foreground">{t('returns.reasonLabel')}</label>
                  <input
                    type="text"
                    value={line.reason}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].reason = e.target.value;
                      setLines(next);
                    }}
                    className="mt-0.5 w-full rounded border px-2 py-1 text-xs"
                  />
                </div>
                <div className="col-span-1 flex items-end justify-end">
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">{t('returns.notesLabel')}</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-amber-600 px-5 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {isSubmitting ? t('returns.submitting') : t('returns.submitReturnBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

