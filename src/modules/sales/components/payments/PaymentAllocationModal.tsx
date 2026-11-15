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
import { Banknote, Loader2 } from 'lucide-react';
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
        throw new Error('Specify at least one positive invoice allocation amount.');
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
        `Payment ${res.payment.paymentNumber} allocated across ${res.allocation.allocations.length} invoice(s).`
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
      toast.error(err instanceof Error ? err.message : 'Failed to allocate payment');
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Banknote className="w-5 h-5 text-emerald-600" />
            Collect & Allocate Payment — {customerName}
          </DialogTitle>
          <DialogDescription>
            Apply full or partial customer payments across one or multiple open invoices.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Payment Method</Label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="w-full h-9 rounded-md border bg-background px-3 text-sm"
              >
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="MOBILE_WALLET">Mobile Wallet</option>
                <option value="STORE_CREDIT">Store Credit</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Reference / Wire ID</Label>
              <Input
                placeholder="TXN / Wire Ref..."
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2 border rounded-md p-3 bg-muted/20">
            <div className="text-xs font-semibold uppercase text-muted-foreground">
              Invoice Allocations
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
                        Open Balance: ${maxVal.toFixed(2)}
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
                        className="h-8 text-right font-mono"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-between items-center text-sm font-semibold px-1">
            <span>Total Payment to Record & Allocate</span>
            <span className="font-mono text-base text-emerald-700">
              ${totalAllocated.toFixed(2)}
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={totalAllocated <= 0 || mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
            Record & Allocate Payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
