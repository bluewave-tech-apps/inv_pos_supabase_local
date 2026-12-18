import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import {
  ArrowLeft,
  CheckCircle2,
  Printer,
  RotateCcw,
  Ban,
  Loader2,
  Link2,
  Banknote,
} from 'lucide-react';
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';
import {
  issueInvoiceServerFn,
  voidInvoiceServerFn,
} from '../../api/sales-invoices.api';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { InvoicePrintView } from './InvoicePrintView';
import { PaymentAllocationModal } from '../payments/PaymentAllocationModal';
import { InvoicePaymentHistoryTable } from '../payments/InvoicePaymentHistoryTable';
import { SalesReturnReconciliationCard } from '../returns/SalesReturnReconciliationCard';

interface InvoiceDetailViewProps {
  invoice: any;
}

export const InvoiceDetailView: React.FC<InvoiceDetailViewProps> = ({ invoice }) => {
  const { t, i18n } = useTranslation('sales');
  const queryClient = useQueryClient();
  const [showPrint, setShowPrint] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [payOpen, setPayOpen] = useState(false);

  const issueMutation = useMutation({
    mutationFn: () => issueInvoiceServerFn({ data: { invoiceId: invoice.id } }),
    onSuccess: (res) => {
      toast.success(
        res.isIdempotentReplay
          ? t('invoices.detail.toastAlreadyPosted', { invoiceNumber: res.invoiceNumber })
          : t('invoices.detail.toastIssued', { invoiceNumber: res.invoiceNumber })
      );
      queryClient.invalidateQueries({ queryKey: ['sales-invoice', invoice.id] });
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : t('invoices.detail.toastIssueError'));
    },
  });

  const voidMutation = useMutation({
    mutationFn: () =>
      voidInvoiceServerFn({
        data: { invoiceId: invoice.id, reason: voidReason },
      }),
    onSuccess: (res: any) => {
      toast.success(
        res.creditNoteNumber
          ? t('invoices.detail.toastVoidedCreditNote', {
              creditNoteNumber: res.creditNoteNumber,
            })
          : t('invoices.detail.toastDraftCancelled', { invoiceNumber: res.invoiceNumber })
      );
      setVoidOpen(false);
      setVoidReason('');
      queryClient.invalidateQueries({ queryKey: ['sales-invoice', invoice.id] });
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : t('invoices.detail.toastVoidError'));
    },
  });

  if (showPrint) {
    return (
      <div className="p-6 max-w-5xl mx-auto">
        <InvoicePrintView invoice={invoice} onClose={() => setShowPrint(false)} />
      </div>
    );
  }

  const canIssue = invoice.status === 'DRAFT';
  const canPay =
    invoice.status === 'POSTED' &&
    Number(invoice.outstandingAmount) > 0 &&
    Boolean(invoice.customerId);
  const canVoid =
    (invoice.status === 'DRAFT' || invoice.status === 'POSTED') &&
    Number(invoice.paidAmount) === 0;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link to="/sales/invoices">
              <ArrowLeft className="w-4 h-4 me-1 rtl:rotate-180" aria-hidden="true" />
              {t('common.back')}
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight font-mono">
              {invoice.invoiceNumber}
            </h1>
            <p className="text-sm text-muted-foreground">
              {invoice.customerName} • {invoice.branchName} / {invoice.warehouseName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {translateSalesEnum(t, 'invoiceStatus', invoice.status)}
          </Badge>
          <Badge variant={invoice.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
            {translateSalesEnum(t, 'paymentStatus', invoice.paymentStatus)}
          </Badge>

          {canIssue && (
            <PermissionGate permission="sales.invoices.issue">
              <Button
                size="sm"
                onClick={() => issueMutation.mutate()}
                disabled={issueMutation.isPending}
              >
                {issueMutation.isPending ? (
                  <Loader2 className="w-4 h-4 me-1.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 me-1.5" aria-hidden="true" />
                )}
                {t('invoices.detail.issueAndPost')}
              </Button>
            </PermissionGate>
          )}

          {canPay && (
            <PermissionGate anyOf={['sales.payments.allocate', 'sales.payments.collect', 'payment.customer.create']}>
              <Button size="sm" variant="default" onClick={() => setPayOpen(true)}>
                <Banknote className="w-4 h-4 me-1.5" />
                {t('invoices.detail.recordPayment')}
              </Button>
            </PermissionGate>
          )}

          {canVoid && (
            <PermissionGate permission="sales.invoices.void">
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setVoidOpen(true)}
              >
                <Ban className="w-4 h-4 me-1.5" />
                {invoice.status === 'POSTED'
                  ? t('invoices.detail.voidCreditNote')
                  : t('invoices.detail.cancelDraft')}
              </Button>
            </PermissionGate>
          )}

          <PermissionGate permission="sales.invoices.print">
            <Button variant="outline" size="sm" onClick={() => setShowPrint(true)}>
              <Printer className="w-4 h-4 me-1.5" />
              {t('invoices.detail.printView')}
            </Button>
          </PermissionGate>

          <PermissionGate anyOf={['return.sales.create', 'refunds.request.create']}>
            <Button asChild variant="outline" size="sm">
              <Link to="/returns/new">
                <RotateCcw className="w-4 h-4 me-1.5" aria-hidden="true" />
                {t('invoices.detail.createReturn')}
              </Link>
            </Button>
          </PermissionGate>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t('invoices.detail.kpiGrandTotal')}</div>
            <div className="text-xl font-bold font-mono mt-1">
              {formatLocaleCurrency(invoice.grandTotal, 'EGP', i18n.language)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t('invoices.detail.kpiPaidAmount')}</div>
            <div className="text-xl font-bold font-mono text-emerald-600 mt-1">
              {formatLocaleCurrency(invoice.paidAmount, 'EGP', i18n.language)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t('invoices.detail.kpiOutstanding')}</div>
            <div className="text-xl font-bold font-mono text-amber-600 mt-1">
              {formatLocaleCurrency(invoice.outstandingAmount, 'EGP', i18n.language)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t('invoices.detail.kpiLinkedOrder')}</div>
            <div className="text-sm font-medium mt-1">
              {invoice.salesOrderId ? (
                <Link
                  to="/sales/orders/$orderId"
                  params={{ orderId: invoice.salesOrderId }}
                  className="text-primary hover:underline font-mono flex items-center gap-1"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  {invoice.salesOrderNumber ||
                    t('common.orderNumberPrefix', { id: invoice.salesOrderId })}
                </Link>
              ) : (
                <span className="text-muted-foreground">{t('invoices.detail.directInvoice')}</span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-base">{t('invoices.detail.linesTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('invoices.detail.colSkuItem')}</TableHead>
                <TableHead>{t('invoices.detail.colWarehouse')}</TableHead>
                <TableHead className="text-end">{t('invoices.detail.colSoldQty')}</TableHead>
                <TableHead className="text-end">{t('invoices.detail.colReturnedQty')}</TableHead>
                <TableHead className="text-end">{t('invoices.detail.colReturnableQty')}</TableHead>
                <TableHead className="text-end">{t('invoices.detail.colUnitPrice')}</TableHead>
                <TableHead className="text-end">{t('invoices.detail.colLineTotal')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(invoice.lines || []).map((line: any) => (
                <TableRow key={line.id}>
                  <TableCell>
                    <div className="font-medium">{line.itemName}</div>
                    <div className="text-xs font-mono text-muted-foreground">
                      {line.itemSku}
                    </div>
                  </TableCell>
                  <TableCell>{line.warehouseName}</TableCell>
                  <TableCell className="text-end font-mono">
                    {formatLocaleNumber(line.quantity, i18n.language, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </TableCell>
                  <TableCell className="text-end font-mono">
                    {formatLocaleNumber(line.returnedQuantity, i18n.language, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </TableCell>
                  <TableCell className="text-end font-mono font-medium text-emerald-600">
                    {formatLocaleNumber(line.returnableQuantity, i18n.language, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </TableCell>
                  <TableCell className="text-end font-mono">
                    {formatLocaleCurrency(line.unitPrice, 'EGP', i18n.language)}
                  </TableCell>
                  <TableCell className="text-end font-mono font-semibold">
                    {formatLocaleCurrency(line.lineTotal, 'EGP', i18n.language)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {invoice.allocations && invoice.allocations.length > 0 && (
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-base">{t('invoices.detail.allocationTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('invoices.detail.colAllocationId')}</TableHead>
                  <TableHead>{t('invoices.detail.colOrderLineId')}</TableHead>
                  <TableHead>{t('invoices.detail.colFulfillmentId')}</TableHead>
                  <TableHead className="text-end">{t('invoices.detail.colAllocatedQty')}</TableHead>
                  <TableHead className="text-end">{t('invoices.detail.colPriceSnapshot')}</TableHead>
                  <TableHead className="text-end">{t('invoices.detail.colLineTotalSnapshot')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoice.allocations.map((alloc: any) => (
                  <TableRow key={alloc.id}>
                    <TableCell className="font-mono text-xs">#{alloc.id}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {t('common.lineNumberPrefix', { id: alloc.salesOrderLineId })}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {alloc.salesFulfillmentId
                        ? t('common.fulfillmentNumberPrefix', { id: alloc.salesFulfillmentId })
                        : '—'}
                    </TableCell>
                    <TableCell className="text-end font-mono">
                      {formatLocaleNumber(alloc.allocatedQuantity, i18n.language, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </TableCell>
                    <TableCell className="text-end font-mono">
                      {formatLocaleCurrency(alloc.unitPriceSnapshot, 'EGP', i18n.language)}
                    </TableCell>
                    <TableCell className="text-end font-mono font-medium">
                      {formatLocaleCurrency(alloc.lineTotalSnapshot, 'EGP', i18n.language)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <InvoicePaymentHistoryTable allocations={invoice.paymentAllocations || []} />

      <SalesReturnReconciliationCard salesInvoiceId={invoice.id} />

      {canPay && invoice.customerId && (
        <PaymentAllocationModal
          open={payOpen}
          onOpenChange={setPayOpen}
          branchId={invoice.branchId}
          customerId={invoice.customerId}
          customerName={invoice.customerName}
          salesOrderId={invoice.salesOrderId || undefined}
          invoices={[
            {
              id: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              outstandingAmount: invoice.outstandingAmount,
            },
          ]}
        />
      )}

      <Dialog open={voidOpen} onOpenChange={setVoidOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {invoice.status === 'POSTED'
                ? t('invoices.detail.voidDialogTitle', { invoiceNumber: invoice.invoiceNumber })
                : t('invoices.detail.cancelDialogTitle', { invoiceNumber: invoice.invoiceNumber })}
            </DialogTitle>
            <DialogDescription>
              {invoice.status === 'POSTED'
                ? t('invoices.detail.voidDialogDesc')
                : t('invoices.detail.cancelDialogDesc')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Input
              placeholder={t('invoices.detail.voidReasonPlaceholder')}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVoidOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => voidMutation.mutate()}
              disabled={voidReason.trim().length < 3 || voidMutation.isPending}
            >
              {voidMutation.isPending && <Loader2 className="w-4 h-4 me-1.5 animate-spin" />}
              {t('invoices.detail.confirmVoid')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
