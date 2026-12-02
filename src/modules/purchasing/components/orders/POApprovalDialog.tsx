/**
 * Purchase Order Approval & Rejection Modal Dialogs
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/orders/POApprovalDialog
 */

import React, { useEffect, useState } from 'react';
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
import { CheckCircle2, XCircle, RotateCcw } from 'lucide-react';

interface POApprovalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (comments: string) => void;
  poNumber: string;
  isSubmitting?: boolean;
}

export const POApprovalDialog: React.FC<POApprovalDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  poNumber,
  isSubmitting = false,
}) => {
  const [comments, setComments] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setComments('');
    }
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(comments);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-primary">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Approve Purchase Order
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to approve purchase order <strong>{poNumber}</strong>? Once approved, the order is commercially binding and eligible for physical goods receipt.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <label className="text-xs font-medium text-muted-foreground block mb-1.5">
              Approval Comments (Optional)
            </label>
            <Input
              placeholder="e.g. Approved per quarterly procurement budget"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isSubmitting ? 'Approving...' : 'Confirm Approval'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

interface PORejectionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  poNumber: string;
  isSubmitting?: boolean;
}

export const PORejectionDialog: React.FC<PORejectionDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  poNumber,
  isSubmitting = false,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setReason('');
    }
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 3) return;
    onConfirm(trimmed);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <XCircle className="w-5 h-5" />
              Reject Purchase Order
            </DialogTitle>
            <DialogDescription>
              Rejecting purchase order <strong>{poNumber}</strong> will terminate the workflow and close the order. A mandatory rejection reason is required for audit trails.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <label className="text-xs font-medium text-muted-foreground block mb-1.5">
              Mandatory Rejection Reason *
            </label>
            <Input
              placeholder="Provide reason for rejection (min 3 chars)..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              minLength={3}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={isSubmitting || reason.trim().length < 3}
            >
              {isSubmitting ? 'Rejecting...' : 'Confirm Rejection'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

interface POReturnDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (comments: string) => void;
  poNumber: string;
  isSubmitting?: boolean;
}

export const POReturnDialog: React.FC<POReturnDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  poNumber,
  isSubmitting = false,
}) => {
  const [comments, setComments] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setComments('');
    }
  }, [isOpen]);

  const trimmedComments = comments.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmedComments.length < 3) return;
    onConfirm(trimmedComments);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <RotateCcw className="w-5 h-5" />
              Return for Correction
            </DialogTitle>
            <DialogDescription>
              Return purchase order <strong>{poNumber}</strong> to the author in Draft status for correction. Please indicate what needs to be changed.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <label className="text-xs font-medium text-muted-foreground block mb-1.5">
              Correction Instructions *
            </label>
            <Input
              placeholder="Describe corrections needed (min 3 chars)..."
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              required
              minLength={3}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-amber-600 hover:bg-amber-700 text-white"
              disabled={isSubmitting || trimmedComments.length < 3}
            >
              {isSubmitting ? 'Returning...' : 'Return Order'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

