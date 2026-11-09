/**
 * Supplier Lifecycle Status Transition Dialog
 * Feature: 009-supplier-management (US1: T017)
 * @module modules/suppliers/components/list/SupplierStatusDialog
 */

import React, { useState } from 'react';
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
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || reason.trim().length < 5) {
      setError('A detailed reason (at least 5 characters) is mandatory.');
      return;
    }
    setError(null);
    try {
      await onConfirm(targetStatus, reason.trim());
      setReason('');
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to update supplier status');
    }
  };

  const isSevere = targetStatus === 'BLOCKED' || targetStatus === 'SUSPENDED';

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            {isSevere ? (
              <ShieldAlert className="h-5 w-5 text-rose-600" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            )}
            <DialogTitle>Change Supplier Status</DialogTitle>
          </div>
          <DialogDescription>
            Transition <span className="font-semibold text-foreground">{supplierName}</span> from{' '}
            <span className="font-medium text-foreground">{currentStatus}</span> to{' '}
            <span className="font-semibold text-primary">{targetStatus}</span>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {error && (
            <div className="flex items-start gap-2 p-2.5 rounded-md bg-rose-50 text-rose-700 text-xs border border-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Mandatory Justification / Reason <span className="text-destructive">*</span>
            </label>
            <textarea
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring min-h-[90px]"
              placeholder="Provide a clear explanation for this lifecycle status transition..."
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              required
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              This action is logged into the immutable audit history.
            </p>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={isSevere ? 'destructive' : 'default'}
              disabled={isLoading || reason.trim().length < 5}
            >
              {isLoading ? 'Processing...' : `Confirm ${targetStatus}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

