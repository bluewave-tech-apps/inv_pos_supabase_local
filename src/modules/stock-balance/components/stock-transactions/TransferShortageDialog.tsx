/**
 * In-Transit Tracking and Shortage Resolution Dialog
 * Feature: 010-transactions-management (US7: T054)
 */

import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Truck } from 'lucide-react';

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
  const [resolutionAction, setResolutionAction] = useState<'WRITE_OFF_LOSS' | 'LOCATED_LATE_RECEIPT'>(
    'LOCATED_LATE_RECEIPT'
  );
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !investigation) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onResolve({
        investigationId: investigation.id,
        resolutionAction,
        resolutionNotes,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <h3 className="text-lg font-bold text-slate-900">
              In-Transit Shortage Investigation ({investigation.reconciliationNumber})
            </h3>
          </div>
          <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-800">
            Close
          </button>
        </div>

        <div className="mb-4 space-y-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          <div className="flex items-center gap-1.5 font-semibold">
            <Truck className="h-4 w-4" /> Discrepancy Summary
          </div>
          {investigation.lines.map((line) => (
            <div key={line.id} className="flex justify-between border-t border-amber-200 pt-1.5">
              <span>Item #{line.inventoryItemId}</span>
              <span>
                Dispatched: <b>{Number(line.dispatchedQuantity).toFixed(2)}</b> | Received:{' '}
                <b>{Number(line.receivedQuantity).toFixed(2)}</b> | Shortage:{' '}
                <b className="text-red-700">{Number(line.shortageQuantity).toFixed(2)}</b>
              </span>
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Resolution Action</label>
            <select
              value={resolutionAction}
              onChange={(e) =>
                setResolutionAction(
                  e.target.value as 'WRITE_OFF_LOSS' | 'LOCATED_LATE_RECEIPT'
                )
              }
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            >
              <option value="LOCATED_LATE_RECEIPT">
                Located / Late Receipt (Credit Destination Warehouse AVAILABLE)
              </option>
              <option value="WRITE_OFF_LOSS">
                Confirm In-Transit Loss Write-Off (Carrier / Shrinkage Claim)
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Investigation Findings & Resolution Notes
            </label>
            <textarea
              required
              rows={3}
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              placeholder="Document carrier claim reference or late arrival inspection..."
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isSubmitting ? 'Resolving...' : 'Resolve Investigation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

