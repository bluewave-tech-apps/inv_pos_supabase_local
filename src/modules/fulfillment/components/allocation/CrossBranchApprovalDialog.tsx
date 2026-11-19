/**
 * Cross-Branch Fulfillment Approval Dialog
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/allocation/CrossBranchApprovalDialog
 */

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { AlertTriangle } from 'lucide-react';

interface CrossBranchApprovalDialogProps {
  isOpen: boolean;
  fulfillmentNumber: string;
  sourceBranchName?: string;
  targetWarehouseName?: string;
  isSubmitting?: boolean;
  onClose: () => void;
  onApprove: (reason: string) => Promise<void>;
}

export const CrossBranchApprovalDialog: React.FC<CrossBranchApprovalDialogProps> = ({
  isOpen,
  fulfillmentNumber,
  sourceBranchName,
  targetWarehouseName,
  isSubmitting = false,
  onClose,
  onApprove,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleApprove = async () => {
    if (reason.trim().length < 5) {
      setError('A justification reason of at least 5 characters is required.');
      return;
    }
    setError(null);
    await onApprove(reason);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-amber-600">
            <AlertTriangle className="h-5 w-5" />
            Cross-Branch Approval Required
          </DialogTitle>
          <DialogDescription>
            Fulfillment <strong>#{fulfillmentNumber}</strong> originates from branch{' '}
            <strong>{sourceBranchName || 'Source Branch'}</strong> but requires stock from{' '}
            <strong>{targetWarehouseName || 'Target Warehouse'}</strong> under a different branch
            jurisdiction.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="approval-reason">
              Authorization Justification <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="approval-reason"
              placeholder="e.g. Local stock shortage, authorized by regional director..."
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleApprove} disabled={isSubmitting || reason.trim().length < 5}>
            {isSubmitting ? 'Approving...' : 'Authorize Cross-Branch'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
