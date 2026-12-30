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
  const { t } = useTranslation('sales');
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      overrideOrderCreditServerFn({
        data: { salesOrderId, reason },
      }),
    onSuccess: (res) => {
      toast.success(t('credit.overrideModal.toastSuccess', { orderNumber: res.orderNumber }));
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['sales-credit-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['sales-order', salesOrderId] });
      onOpenChange(false);
      onOverridden?.();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : t('credit.overrideModal.toastError'));
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-600" />
            {orderNumber
              ? t('credit.overrideModal.titleWithOrder', { orderNumber })
              : t('credit.overrideModal.title')}
          </DialogTitle>
          <DialogDescription>
            {t('credit.overrideModal.description')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          <Label htmlFor="credit-override-reason">
            {t('credit.overrideModal.justificationLabel')}
          </Label>
          <Input
            id="credit-override-reason"
            placeholder={t('credit.overrideModal.placeholder')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={reason.trim().length < 5 || mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="w-4 h-4 me-1.5 animate-spin" />}
            {t('credit.overrideModal.approveAction')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
