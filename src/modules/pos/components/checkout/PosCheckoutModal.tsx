/**
 * POS Checkout Confirmation Modal Component
 * Feature: 016-sales-management (T031)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, CreditCard, Receipt, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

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
  if (!open || !result) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="pb-3 border-b">
          <CardTitle className="flex items-center gap-2 text-lg text-emerald-700">
            <CheckCircle2 className="w-5 h-5" />
            {t('checkout.modal.title')}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 space-y-4">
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

          <div className="border-t pt-3 space-y-1.5 text-sm">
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
            <div className="flex justify-between font-bold text-base border-t pt-2">
              <span>{t('checkout.modal.total')}</span>
              <span className="font-mono">{result.totalAmount}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span className="flex items-center gap-1">
                <CreditCard className="w-3.5 h-3.5" />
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

          <div className="flex items-center justify-end gap-2 pt-2">
            {onPrintReceipt && (
              <Button variant="outline" size="sm" onClick={onPrintReceipt}>
                <Printer className="w-4 h-4 me-1.5" />
                {t('checkout.modal.printReceipt')}
              </Button>
            )}
            <Button size="sm" onClick={onClose}>
              <Receipt className="w-4 h-4 me-1.5" />
              {t('checkout.modal.newSale')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
