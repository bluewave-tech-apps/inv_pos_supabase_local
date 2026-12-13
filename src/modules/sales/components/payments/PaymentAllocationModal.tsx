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
import { Banknote, Loader2 } from 'lucide-react';
import { formatLocaleCurrency } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';
import { collectAndAllocateInvoicePaymentServerFn } from '../../api/sales-payments.api';

interface PaymentAllocationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchId: string;
  customerId: string;
  customerName: string;
  salesOrderId?: string;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    outstandingAmount: string;
  }>;
  onCompleted?: () => void;
}

export const PaymentAllocationModal: React.FC<PaymentAllocationModalProps> = ({
  open,
  onOpenChange,
  branchId,
  customerId,
  customerName,
  salesOrderId,
  invoices,
  onCompleted,
}) => {
  const { t, i18n } = useTranslation('sales');
  const queryClient = useQueryClient();
  const [paymentMethod, setPaymentMethod] = useState<
    'CASH' | 'CARD' | 'BANK_TRANSFER' | 'MOBILE_WALLET' | 'STORE_CREDIT' | 'OTHER'
  >('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, string>>(() =>
    Object.fromEntries(invoices.map((i) => [i.id, Number(i.outstandingAmount).toFixed(2)]))
  );

  const totalAllocated = invoices.reduce(
    (sum, inv) => sum + Number(allocMap[inv.id] ?? inv.outstandingAmount ?? 0),
    0
  );

  const mutation = useMutation({
    mutationFn: async () => {
      const allocations = invoices
        .map((inv) => ({
          salesInvoiceId: inv.id,
          allocatedAmount: Number(allocMap[inv.id] ?? 0).toFixed(4),
        }))
        .filter((a) => Number(a.allocatedAmount) > 0);

      if (allocations.length === 0) {
        throw new Error(t('validation.minOnePositiveAllocation'));
      }

      const sumAmt = allocations.reduce((s, a) => s + Number(a.allocatedAmount), 0);
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `pay-alloc-${crypto.randomUUID()}`
          : `pay-alloc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      return await collectAndAllocateInvoicePaymentServerFn({
        data: {
          branchId,
          customerId,
          paymentMethod,
          amount: sumAmt.toFixed(4),
          paymentReference: reference || undefined,
          idempotencyKey,
          allocations,
        },
      });
    },
    onSuccess: (res) => {
      toast.success(
        t('payments.modal.toastSuccess', {
          paymentNumber: res.payment.paymentNumber,
          count: res.allocation.allocations.length,
        })
      );
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] });
      if (salesOrderId) {
        queryClient.invalidateQueries({ queryKey: ['sales-order', salesOrderId] });
        queryClient.invalidateQueries({ queryKey: ['order-payment-summary', salesOrderId] });
      }
      for (const inv of invoices) {
        queryClient.invalidateQueries({ queryKey: ['sales-invoice', inv.id] });
      }
      onOpenChange(false);
      onCompleted?.();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : t('payments.modal.toastError'));
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Banknote className="w-5 h-5 text-emerald-600" />
            {t('payments.modal.title', { customerName })}
          </DialogTitle>
          <DialogDescription>
            {t('payments.modal.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{t('payments.modal.methodLabel')}</Label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="w-full h-9 rounded-md border bg-background px-3 text-sm"
              >
                <option value="BANK_TRANSFER">
                  {translateSalesEnum(t, 'paymentMethod', 'BANK_TRANSFER')}
                </option>
                <option value="CASH">{translateSalesEnum(t, 'paymentMethod', 'CASH')}</option>
                <option value="CARD">{translateSalesEnum(t, 'paymentMethod', 'CARD')}</option>
                <option value="MOBILE_WALLET">
                  {translateSalesEnum(t, 'paymentMethod', 'MOBILE_WALLET')}
                </option>
                <option value="STORE_CREDIT">
                  {translateSalesEnum(t, 'paymentMethod', 'STORE_CREDIT')}
                </option>
                <option value="OTHER">{translateSalesEnum(t, 'paymentMethod', 'OTHER')}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>{t('payments.modal.referenceLabel')}</Label>
              <Input
                placeholder={t('payments.modal.referencePlaceholder')}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2 border rounded-md p-3 bg-muted/20">
            <div className="text-xs font-semibold uppercase text-muted-foreground">
              {t('payments.modal.allocationsLabel')}
            </div>
            <div className="divide-y">
              {invoices.map((inv) => {
                const maxVal = Number(inv.outstandingAmount);
                const val = allocMap[inv.id] ?? maxVal.toFixed(2);
                return (
                  <div
                    key={inv.id}
                    className="py-2 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-mono text-sm font-medium">{inv.invoiceNumber}</div>
                      <div className="text-xs text-muted-foreground">
                        {t('payments.modal.openBalance', {
                          amount: formatLocaleCurrency(maxVal, 'EGP', i18n.language),
                        })}
                      </div>
                    </div>
                    <div className="w-36">
                      <Input
                        type="number"
                        min="0"
                        max={maxVal}
                        step="0.01"
                        value={val}
                        onChange={(e) =>
                          setAllocMap((prev) => ({ ...prev, [inv.id]: e.target.value }))
                        }
                        className="h-8 text-end font-mono"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-between items-center text-sm font-semibold px-1">
            <span>{t('payments.modal.totalLabel')}</span>
            <span className="font-mono text-base text-emerald-700">
              {formatLocaleCurrency(totalAllocated, 'EGP', i18n.language)}
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={totalAllocated <= 0 || mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="w-4 h-4 me-1.5 animate-spin" />}
            {t('payments.modal.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
