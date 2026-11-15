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
import { Ban, Loader2 } from 'lucide-react';
import { cancelSalesOrderServerFn } from '../../api/sales-orders.api';

interface OrderCancelModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  salesOrderId: string;
  orderNumber: string;
  onCancelled?: () => void;
}

export const OrderCancelModal: React.FC<OrderCancelModalProps> = ({
  open,
  onOpenChange,
  salesOrderId,
  orderNumber,
  onCancelled,
}) => {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      cancelSalesOrderServerFn({
        data: { salesOrderId, reason },
      }),
    onSuccess: () => {
      toast.success(`Sales Order ${orderNumber} cancelled and reservations released.`);
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      queryClient.invalidateQueries({ queryKey: ['sales-order', salesOrderId] });
      onOpenChange(false);
      onCancelled?.();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel sales order');
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-rose-700">
            <Ban className="w-5 h-5" />
            Cancel Sales Order ({orderNumber})
          </DialogTitle>
          <DialogDescription>
            Unfulfilled inventory reservations and pending fulfillment tasks will be released back to available stock. Dispatched shipments and posted invoices remain preserved.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          <Label htmlFor="order-cancel-reason">Mandatory Cancellation Reason</Label>
          <Input
            id="order-cancel-reason"
            placeholder="Minimum 5 characters explaining why this order is being cancelled..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Keep Order
          </Button>
          <Button
            variant="destructive"
            onClick={() => mutation.mutate()}
            disabled={reason.trim().length < 5 || mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
            Confirm Cancellation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
