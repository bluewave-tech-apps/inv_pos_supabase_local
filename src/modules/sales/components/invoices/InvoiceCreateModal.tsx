import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';
import {
  getBillableOrdersServerFn,
  createAllocatedInvoiceServerFn,
} from '../../api/sales-invoices.api';
import { Loader2, FilePlus2 } from 'lucide-react';

interface InvoiceCreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultSalesOrderId?: string;
  onCreated?: (invoiceId: string) => void;
}

export const InvoiceCreateModal: React.FC<InvoiceCreateModalProps> = ({
  open,
  onOpenChange,
  defaultSalesOrderId,
  onCreated,
}) => {
  const { t, i18n } = useTranslation('sales');
  const queryClient = useQueryClient();
  const [selectedOrderId, setSelectedOrderId] = useState<string>(defaultSalesOrderId ?? '');
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [dueDate, setDueDate] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (open && defaultSalesOrderId) {
      setSelectedOrderId(defaultSalesOrderId);
      setQuantities({});
    }
  }, [open, defaultSalesOrderId]);

  const { data: billableOrders = [], isLoading } = useQuery({
    queryKey: ['billable-orders', defaultSalesOrderId],
    queryFn: () =>
      getBillableOrdersServerFn({
        data: defaultSalesOrderId ? { salesOrderId: defaultSalesOrderId } : undefined,
      }),
    enabled: open,
  });

  const activeOrder =
    billableOrders.find((o) => o.id === selectedOrderId) ??
    (billableOrders.length === 1 && !selectedOrderId ? billableOrders[0] : undefined);

  const effectiveOrderId = activeOrder?.id ?? selectedOrderId;

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!activeOrder) {
        throw new Error(t('validation.selectSalesOrder'));
      }

      const selectedLines = activeOrder.lines
        .map((line) => {
          const val = quantities[line.salesOrderLineId] ?? line.remainingToInvoice;
          return {
            salesOrderLineId: line.salesOrderLineId,
            quantityToInvoice: Number(val).toFixed(4),
          };
        })
        .filter((l) => Number(l.quantityToInvoice) > 0);

      if (selectedLines.length === 0) {
        throw new Error(t('validation.minOnePositiveLine'));
      }

      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `inv-alloc-${crypto.randomUUID()}`
          : `inv-alloc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      return await createAllocatedInvoiceServerFn({
        data: {
          salesOrderId: activeOrder.id,
          dueDate: dueDate || undefined,
          notes: notes || undefined,
          idempotencyKey,
          lines: selectedLines,
        },
      });
    },
    onSuccess: (created) => {
      toast.success(
        t('invoices.createModal.toastCreated', { invoiceNumber: created.invoiceNumber })
      );
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['billable-orders'] });
      if (effectiveOrderId) {
        queryClient.invalidateQueries({ queryKey: ['sales-order', effectiveOrderId] });
        queryClient.invalidateQueries({ queryKey: ['sales-order-detail', effectiveOrderId] });
      }
      onOpenChange(false);
      onCreated?.(created.id);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : t('invoices.createModal.toastError'));
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FilePlus2 className="w-5 h-5 text-primary" />
            {t('invoices.createModal.title')}
          </DialogTitle>
          <DialogDescription>
            {t('invoices.createModal.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="billable-order">{t('invoices.createModal.salesOrderLabel')}</Label>
            {isLoading ? (
              <div className="text-sm text-muted-foreground flex items-center gap-2 py-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                {t('invoices.createModal.loadingOrders')}
              </div>
            ) : billableOrders.length === 0 ? (
              <div className="text-sm text-amber-600 bg-amber-50/50 border border-amber-200 rounded-md p-3">
                {t('invoices.createModal.noBillableOrders')}
              </div>
            ) : (
              <select
                id="billable-order"
                value={effectiveOrderId}
                onChange={(e) => {
                  setSelectedOrderId(e.target.value);
                  setQuantities({});
                }}
                className="w-full h-9 rounded-md border bg-background px-3 text-sm"
              >
                <option value="">{t('invoices.createModal.selectOrderPlaceholder')}</option>
                {billableOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {t('invoices.createModal.orderOption', {
                      orderNumber: o.orderNumber,
                      customerName: o.customerName,
                      status: translateSalesEnum(t, 'orderStatus', o.status),
                      total: formatLocaleCurrency(o.grandTotal, 'EGP', i18n.language),
                    })}
                  </option>
                ))}
              </select>
            )}
          </div>

          {activeOrder && (
            <div className="space-y-2 border rounded-md p-3 bg-muted/20">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('invoices.createModal.remainingLinesLabel')}
              </div>
              <div className="divide-y">
                {activeOrder.lines.map((line) => {
                  const currentVal =
                    quantities[line.salesOrderLineId] ?? line.remainingToInvoice;
                  return (
                    <div
                      key={line.salesOrderLineId}
                      className="py-2.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate">{line.itemName}</div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {t('invoices.createModal.lineMeta', {
                            sku: line.itemSku,
                            ordered: formatLocaleNumber(line.orderedQuantity, i18n.language, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            }),
                            billed: formatLocaleNumber(line.invoicedQuantity, i18n.language, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            }),
                            remaining: formatLocaleNumber(line.remainingToInvoice, i18n.language, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            }),
                          })}
                        </div>
                      </div>
                      <div className="w-32">
                        <Label className="text-[11px] text-muted-foreground">
                          {t('invoices.createModal.qtyToInvoiceLabel')}
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          max={Number(line.remainingToInvoice)}
                          step="1"
                          value={currentVal}
                          onChange={(e) =>
                            setQuantities((prev) => ({
                              ...prev,
                              [line.salesOrderLineId]: e.target.value,
                            }))
                          }
                          className="h-8 text-end font-mono"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="inv-due-date">{t('invoices.createModal.dueDateLabel')}</Label>
              <Input
                id="inv-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-notes">{t('invoices.createModal.notesLabel')}</Label>
              <Input
                id="inv-notes"
                placeholder={t('invoices.createModal.notesPlaceholder')}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => createMutation.mutate()}
            disabled={!activeOrder || createMutation.isPending}
          >
            {createMutation.isPending && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
            {t('invoices.createModal.createDraft')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
