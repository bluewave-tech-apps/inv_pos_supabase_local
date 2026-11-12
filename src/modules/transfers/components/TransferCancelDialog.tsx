/**
 * Transfer Cancellation Confirmation Dialog with Reservation Release
 * Feature: 011-inventory-transfers (US2: T025)
 */

import React, { useState } from 'react';
import { AlertOctagon, X } from 'lucide-react';
import { cancelTransferRequestServerFn } from '../api/transfer-requests.api';

export interface TransferCancelDialogProps {
  isOpen: boolean;
  transferId: string;
  transferNumber: string;
  companyId: string;
  actorEmployeeId: string;
  onClose: () => void;
  onCancelled?: () => void;
}

export const TransferCancelDialog: React.FC<TransferCancelDialogProps> = ({
  isOpen,
  transferId,
  transferNumber,
  companyId,
  actorEmployeeId,
  onClose,
  onCancelled,
}) => {
  const [cancellationReason, setCancellationReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cancellationReason.trim().length < 3) {
      setError('Cancellation reason is required (minimum 3 characters).');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await cancelTransferRequestServerFn({
        data: {
          transferId,
          companyId,
          actorEmployeeId,
          cancellationReason: cancellationReason.trim(),
        },
      });
      setCancellationReason('');
      onCancelled?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel transfer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-red-600">
            <AlertOctagon className="h-5 w-5" />
            <h3 className="text-base font-semibold">Cancel Transfer {transferNumber}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirmCancel} className="mt-4 space-y-4">
          <p className="text-xs text-slate-600">
            Cancelling this transfer will immediately release all active stock reservations at the
            source warehouse back to <span className="font-semibold">AVAILABLE</span> status.
            Transfers that have already been dispatched cannot be cancelled.
          </p>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Cancellation Reason *
            </label>
            <textarea
              rows={3}
              required
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
              placeholder="Explain why this transfer is being cancelled..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Keep Transfer
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {submitting ? 'Releasing Reservations...' : 'Confirm Cancellation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

