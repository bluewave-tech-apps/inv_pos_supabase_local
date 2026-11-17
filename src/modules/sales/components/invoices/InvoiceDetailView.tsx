import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
          ? `Invoice ${res.invoiceNumber} was already posted.`
          : `Invoice ${res.invoiceNumber} issued and posted.`
      );
      queryClient.invalidateQueries({ queryKey: ['sales-invoice', invoice.id] });
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to issue invoice');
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
          ? `Invoice voided via Credit Note ${res.creditNoteNumber}.`
          : `Draft invoice ${res.invoiceNumber} cancelled.`
      );
      setVoidOpen(false);
      setVoidReason('');
      queryClient.invalidateQueries({ queryKey: ['sales-invoice', invoice.id] });
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to void invoice');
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
          <Link to="/sales/invoices">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          </Link>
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
          <Badge variant="outline">{invoice.status}</Badge>
          <Badge variant={invoice.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
            {invoice.paymentStatus}
          </Badge>

          {canIssue && (
            <PermissionGate permission="sales.invoices.issue">
              <Button
                size="sm"
                onClick={() => issueMutation.mutate()}
                disabled={issueMutation.isPending}
              >
                {issueMutation.isPending ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                )}
                Issue & Post Invoice
              </Button>
            </PermissionGate>
          )}

          {canPay && (
            <PermissionGate anyOf={['sales.payments.allocate', 'sales.payments.collect', 'payment.customer.create']}>
              <Button size="sm" variant="default" onClick={() => setPayOpen(true)}>
                <Banknote className="w-4 h-4 mr-1.5" />
                Record Payment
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
                <Ban className="w-4 h-4 mr-1.5" />
                {invoice.status === 'POSTED' ? 'Void / Credit Note' : 'Cancel Draft'}
              </Button>
            </PermissionGate>
          )}

          <PermissionGate permission="sales.invoices.print">
            <Button variant="outline" size="sm" onClick={() => setShowPrint(true)}>
              <Printer className="w-4 h-4 mr-1.5" />
              Print View
            </Button>
          </PermissionGate>

          <PermissionGate anyOf={['return.sales.create', 'refunds.request.create']}>
            <Link to="/returns/new">
              <Button variant="outline" size="sm">
                <RotateCcw className="w-4 h-4 mr-1.5" />
                Create Return
              </Button>
            </Link>
          </PermissionGate>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Grand Total</div>
            <div className="text-xl font-bold font-mono mt-1">
              ${Number(invoice.grandTotal).toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Paid Amount</div>
            <div className="text-xl font-bold font-mono text-emerald-600 mt-1">
              ${Number(invoice.paidAmount).toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Outstanding</div>
            <div className="text-xl font-bold font-mono text-amber-600 mt-1">
              ${Number(invoice.outstandingAmount).toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Linked Order</div>
            <div className="text-sm font-medium mt-1">
              {invoice.salesOrderId ? (
                <Link
                  to="/sales/orders/$orderId"
                  params={{ orderId: invoice.salesOrderId }}
                  className="text-primary hover:underline font-mono flex items-center gap-1"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  {invoice.salesOrderNumber || `SO #${invoice.salesOrderId}`}
                </Link>
              ) : (
                <span className="text-muted-foreground">Direct Invoice</span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-base">Invoice Line Items & Return Eligibility</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU / Item</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">Sold Qty</TableHead>
                <TableHead className="text-right">Returned Qty</TableHead>
                <TableHead className="text-right">Returnable Qty</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Line Total</TableHead>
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
                  <TableCell className="text-right font-mono">
                    {Number(line.quantity).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {Number(line.returnedQuantity).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right font-mono font-medium text-emerald-600">
                    {Number(line.returnableQuantity).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    ${Number(line.unitPrice).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold">
                    ${Number(line.lineTotal).toFixed(2)}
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
            <CardTitle className="text-base">Sales Order Allocation Trace</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Allocation ID</TableHead>
                  <TableHead>Order Line ID</TableHead>
                  <TableHead>Fulfillment ID</TableHead>
                  <TableHead className="text-right">Allocated Qty</TableHead>
                  <TableHead className="text-right">Price Snapshot</TableHead>
                  <TableHead className="text-right">Line Total Snapshot</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoice.allocations.map((alloc: any) => (
                  <TableRow key={alloc.id}>
                    <TableCell className="font-mono text-xs">#{alloc.id}</TableCell>
                    <TableCell className="font-mono text-xs">Line #{alloc.salesOrderLineId}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {alloc.salesFulfillmentId ? `FUL #${alloc.salesFulfillmentId}` : '—'}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {Number(alloc.allocatedQuantity).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      ${Number(alloc.unitPriceSnapshot).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-medium">
                      ${Number(alloc.lineTotalSnapshot).toFixed(2)}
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
                ? `Issue Credit Note & Void ${invoice.invoiceNumber}`
                : `Cancel Draft Invoice ${invoice.invoiceNumber}`}
            </DialogTitle>
            <DialogDescription>
              {invoice.status === 'POSTED'
                ? 'Posted invoices are legally immutable. This action creates a Credit Note reversal and frees the un-paid order allocation.'
                : 'Cancels the draft invoice and restores remaining billable quantities on the Sales Order.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Input
              placeholder="Reason for voiding / reversal (min 3 characters)..."
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVoidOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => voidMutation.mutate()}
              disabled={voidReason.trim().length < 3 || voidMutation.isPending}
            >
              {voidMutation.isPending && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              Confirm Void
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
