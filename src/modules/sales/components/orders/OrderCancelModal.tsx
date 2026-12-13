import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('sales');
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      cancelSalesOrderServerFn({
        data: { salesOrderId, reason },
      }),
    onSuccess: () => {
      toast.success(t('orders.cancelModal.toastSuccess', { orderNumber }));
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      queryClient.invalidateQueries({ queryKey: ['sales-order', salesOrderId] });
      onOpenChange(false);
      onCancelled?.();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : t('orders.cancelModal.toastError'));
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-rose-700">
            <Ban className="w-5 h-5" />
            {t('orders.cancelModal.title', { orderNumber })}
          </DialogTitle>
          <DialogDescription>
            {t('orders.cancelModal.description')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          <Label htmlFor="order-cancel-reason">{t('orders.cancelModal.reasonLabel')}</Label>
          <Input
            id="order-cancel-reason"
            placeholder={t('orders.cancelModal.reasonPlaceholder')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('orders.cancelModal.keepOrder')}
          </Button>
          <Button
            variant="destructive"
            onClick={() => mutation.mutate()}
            disabled={reason.trim().length < 5 || mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="w-4 h-4 me-1.5 animate-spin" />}
            {t('orders.cancelModal.confirmCancellation')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
