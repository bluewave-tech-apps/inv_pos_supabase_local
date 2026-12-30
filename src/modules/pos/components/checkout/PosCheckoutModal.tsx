/**
 * POS Checkout Confirmation Modal Component
 * Feature: 016-sales-management (T031)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, CreditCard, Receipt, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface PosCheckoutResultSummary {
  invoiceId: string;
  invoiceNumber: string;
  salesOrderId?: string;
  salesOrderNumber?: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  paidAmount: string;
  changeDue: string;
  paymentStatus: string;
  postedAt: string;
}

interface PosCheckoutModalProps {
  open: boolean;
  result: PosCheckoutResultSummary | null;
  onClose: () => void;
  onPrintReceipt?: () => void;
}

export function PosCheckoutModal({
  open,
  result,
  onClose,
  onPrintReceipt,
}: PosCheckoutModalProps) {
  const { t } = useTranslation('pos');
  if (!result) return null;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md p-5">
        <DialogHeader className="pb-3 border-b border-border">
          <DialogTitle className="flex items-center gap-2 text-lg text-[var(--status-emerald-text)]">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            <span>{t('checkout.modal.title')}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            {result.invoiceNumber}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('checkout.modal.invoiceNumber')}</span>
              <span className="font-mono font-medium">{result.invoiceNumber}</span>
            </div>
            {result.salesOrderNumber && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('checkout.modal.salesOrderNumber')}</span>
                <span className="font-mono font-medium">{result.salesOrderNumber}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('checkout.modal.paymentStatus')}</span>
              <Badge variant={result.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
                {t(`checkout.modal.paymentStatuses.${result.paymentStatus}`, {
                  defaultValue: result.paymentStatus,
                })}
              </Badge>
            </div>
          </div>

          <div className="border-t border-border pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('checkout.modal.subtotal')}</span>
              <span className="font-mono">{result.subtotal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('checkout.modal.discount')}</span>
              <span className="font-mono">-{result.discountAmount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('checkout.modal.tax')}</span>
              <span className="font-mono">{result.taxAmount}</span>
            </div>
            <div className="flex justify-between font-bold text-base border-t border-border pt-2">
              <span>{t('checkout.modal.total')}</span>
              <span className="font-mono">{result.totalAmount}</span>
            </div>
            <div className="flex justify-between text-[var(--status-emerald-text)]">
              <span className="flex items-center gap-1">
                <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                {t('checkout.modal.paid')}
              </span>
              <span className="font-mono font-medium">{result.paidAmount}</span>
            </div>
            {Number(result.changeDue) > 0 && (
              <div className="flex justify-between font-medium">
                <span>{t('checkout.modal.changeDue')}</span>
                <span className="font-mono">{result.changeDue}</span>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="pt-2">
          {onPrintReceipt && (
            <Button variant="outline" size="sm" onClick={onPrintReceipt}>
              <Printer className="w-4 h-4 me-1.5" aria-hidden="true" />
              {t('checkout.modal.printReceipt')}
            </Button>
          )}
          <Button size="sm" onClick={onClose}>
            <Receipt className="w-4 h-4 me-1.5" aria-hidden="true" />
            {t('checkout.modal.newSale')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
