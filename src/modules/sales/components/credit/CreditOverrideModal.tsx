import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import { toast } from 'sonner';
import { Loader2, ShieldAlert } from 'lucide-react';
import { overrideOrderCreditServerFn } from '../../api/sales-credit.api';

interface CreditOverrideModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  salesOrderId: string;
  orderNumber?: string;
  onOverridden?: () => void;
}

export const CreditOverrideModal: React.FC<CreditOverrideModalProps> = ({
  open,
  onOpenChange,
  salesOrderId,
  orderNumber,
  onOverridden,
}) => {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      overrideOrderCreditServerFn({
        data: { salesOrderId, reason },
      }),
    onSuccess: (res) => {
      toast.success(`Credit hold overridden for Order ${res.orderNumber}.`);
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['sales-credit-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['sales-order', salesOrderId] });
      onOpenChange(false);
      onOverridden?.();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to override credit hold');
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-600" />
            Override Order Credit Hold {orderNumber ? `(${orderNumber})` : ''}
          </DialogTitle>
          <DialogDescription>
            Authorized managers may override credit limit blocks with a mandatory audited justification.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          <Label htmlFor="credit-override-reason">Override Justification</Label>
          <Input
            id="credit-override-reason"
            placeholder="e.g., Wire confirmation received from customer CFO..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={reason.trim().length < 5 || mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
            Approve Credit Override
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
