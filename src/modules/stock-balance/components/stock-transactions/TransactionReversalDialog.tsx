/**
 * Transaction Reversal Dialog Component
 * Feature: 007-stock-balance-engine (US7 / T050)
 */

import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RotateCcw, AlertTriangle, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { reverseStockTransactionServerFn } from '../../api/stock-transactions.server';
import { invalidateStockQueries } from '../../utils/invalidate-stock-queries';

interface TransactionReversalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  targetTransaction?: {
    id: string;
    transactionNumber: string;
    transactionType: string;
    warehouseName?: string;
    linesCount?: number;
  } | null;
}

export function TransactionReversalDialog({
  isOpen,
  onClose,
  onSuccess,
  targetTransaction,
}: TransactionReversalDialogProps) {
  const queryClient = useQueryClient();
  const [reversalReason, setReversalReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setReversalReason('');
    setErrorMessage(null);
    setSuccessMessage(null);
  }, [isOpen, targetTransaction?.id]);

  const isTransferBlocked =
    targetTransaction?.transactionType === 'TRANSFER_DISPATCH' ||
    targetTransaction?.transactionType === 'TRANSFER_RECEIPT';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTransaction || isTransferBlocked) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    if (!reversalReason.trim() || reversalReason.trim().length < 5) {
      setErrorMessage('Please provide a detailed business justification reason (minimum 5 characters).');
      return;
    }

    setIsSubmitting(true);
    try {
      const idempotencyKey = `idemp-rev-${targetTransaction.id}-${Date.now()}`;
      const result = await reverseStockTransactionServerFn({
        data: {
          transactionId: targetTransaction.id,
          reversalReason: reversalReason.trim(),
          idempotencyKey,
        },
      });

      await invalidateStockQueries(queryClient);
      setSuccessMessage(
        `Compensatory Reversal ${result.transactionNumber} posted successfully! Original status transitioned to REVERSED.`
      );
      setTimeout(() => {
        onSuccess?.();
        onClose();
        setReversalReason('');
      }, 1300);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to reverse inventory transaction');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-amber-600" />
            <DialogTitle>Reverse Inventory Transaction</DialogTitle>
          </div>
          <DialogDescription>
            Post an immutable compensatory reversal document that generates inverse ledger entries.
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

          {targetTransaction && (
            <div className="p-3 bg-muted/40 rounded-lg border space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Document #:</span>
                <span className="font-mono font-semibold">{targetTransaction.transactionNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Type:</span>
                <Badge variant="outline" className="text-xs">
                  {targetTransaction.transactionType}
                </Badge>
              </div>
              {targetTransaction.warehouseName && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Warehouse:</span>
                  <span>{targetTransaction.warehouseName}</span>
                </div>
              )}
            </div>
          )}

          {isTransferBlocked ? (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Posted <strong>{targetTransaction?.transactionType}</strong> documents cannot be
                reversed directly (011 FR-029). Use formal receiving, transfer exception
                reconciliation, or the Recall to Source action for open standalone dispatches.
              </span>
            </div>
          ) : (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                This will generate an immutable <strong>INVENTORY_REVERSAL</strong> document with mirror opposite quantities. Original records will NOT be deleted.
              </span>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="reversal-reason">
              Business Justification / Reversal Reason <span className="text-destructive">*</span>
            </Label>
            <Input
              id="reversal-reason"
              placeholder="e.g. Erroneous quantity entered during physical receiving"
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              disabled={isSubmitting || isTransferBlocked}
              required
              minLength={5}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || isTransferBlocked}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Execute Reversal
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

