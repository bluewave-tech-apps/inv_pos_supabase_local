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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { CustomerStatusAction } from '../types/customer.types';

interface StatusChangeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action: CustomerStatusAction | null;
  customerName: string;
  onConfirm: (action: CustomerStatusAction, reason: string) => void;
  isSubmitting?: boolean;
}

export function StatusChangeDialog({
  open,
  onOpenChange,
  action,
  customerName,
  onConfirm,
  isSubmitting,
}: StatusChangeDialogProps) {
  const [reason, setReason] = useState('');

  if (!action) return null;

  const requiresReason = action === 'BLOCK' || action === 'ARCHIVE';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Confirm Status Action: {action}</DialogTitle>
          <DialogDescription>
            Update lifecycle status for <span className="font-semibold">{customerName}</span>. Historical transactions and invoices remain intact.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="status-reason">
            Reason {requiresReason ? '(Required)' : '(Optional)'}
          </Label>
          <Textarea
            id="status-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Provide audit reason..."
            rows={3}
          />
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={action === 'BLOCK' || action === 'ARCHIVE' ? 'destructive' : 'default'}
            disabled={isSubmitting || (requiresReason && reason.trim().length < 3)}
            onClick={() => {
              onConfirm(action, reason.trim());
              setReason('');
            }}
          >
            Confirm {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
