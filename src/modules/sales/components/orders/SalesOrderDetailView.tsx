/**
 * Sales Order Detail View Component
 * Feature: 016-sales-management (T026)
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
  Receipt,
  Package,
  FilePlus2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { OrderTimeline } from './OrderTimeline';
import { OrderPriceHistoryTab } from './OrderPriceHistoryTab';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';

interface SalesOrderDetailViewProps {
  order: any;
  onConfirm?: () => void;
  onApprove?: (approvalId: string, decision: 'APPROVED' | 'REJECTED') => void;
  onCancel?: () => void;
  onCreateInvoice?: () => void;
  isBusy?: boolean;
}

export function SalesOrderDetailView({
  order,
  onConfirm,
  onApprove,
  onCancel,
  onCreateInvoice,
  isBusy,
}: SalesOrderDetailViewProps) {
  const pendingApproval = (order.approvals || []).find((a: any) => a.status === 'PENDING');
  const hasUninvoicedLines = (order.lines || []).some(
    (l: any) => Number(l.orderedQuantity ?? 0) > Number(l.invoicedQuantity ?? 0)
  );

  return (
    <div className="space-y-6">
      {order.isCreditHold && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 flex items-center gap-3 text-sm text-destructive">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <div>
            <strong>Credit Hold Active:</strong> Customer credit exposure exceeds authorized limit.
            Supervisor override required prior to confirmation/dispatch.
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Order Status</div>
            <div className="mt-1 flex items-center gap-2">
              <Badge>{order.status}</Badge>
              {order.salesTypeName && <Badge variant="outline">{order.salesTypeName}</Badge>}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Fulfillment</div>
            <div className="mt-1">
              <Badge variant="outline">{order.fulfillmentStatus || 'UNFULFILLED'}</Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Payment Status</div>
            <div className="mt-1">
              <Badge variant={order.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
                {order.paymentStatus || 'UNPAID'}
              </Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Grand Total</div>
            <div className="mt-1 text-xl font-bold font-mono">{order.grandTotal}</div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(order.status === 'DRAFT' ||
          (order.status === 'PENDING_APPROVAL' && order.approvalStatus === 'APPROVED')) &&
          onConfirm && (
            <Button onClick={onConfirm} disabled={isBusy}>
              <CheckCircle2 className="w-4 h-4 mr-2" />
              Confirm & Reserve Stock
            </Button>
          )}

        {pendingApproval && onApprove && (
          <>
            <Button
              variant="default"
              onClick={() => onApprove(pendingApproval.id, 'APPROVED')}
              disabled={isBusy}
            >
              <ShieldCheck className="w-4 h-4 mr-2" />
              Approve Commercial Exception
            </Button>
            <Button
              variant="outline"
              onClick={() => onApprove(pendingApproval.id, 'REJECTED')}
              disabled={isBusy}
            >
              Reject Exception
            </Button>
          </>
        )}

        {order.status !== 'CANCELLED' &&
          order.status !== 'FULFILLED' &&
          order.status !== 'COMPLETED' &&
          onCancel && (
            <Button variant="destructive" onClick={onCancel} disabled={isBusy}>
              <XCircle className="w-4 h-4 mr-2" />
              Cancel Order
            </Button>
          )}

        {(order.status === 'CONFIRMED' ||
          order.status === 'PROCESSING' ||
          order.status === 'PARTIALLY_FULFILLED') &&
          order.fulfillmentStatus !== 'FULFILLED' && (
            <Button variant="outline" asChild>
              <Link
                to="/fulfillment/awaiting-fulfillment"
                search={{ search: order.orderNumber }}
              >
                <Package className="w-4 h-4 mr-2" />
                Process in Warehouse Fulfillment
              </Link>
            </Button>
          )}

        {(order.status === 'CONFIRMED' ||
          order.status === 'PROCESSING' ||
          order.status === 'PARTIALLY_FULFILLED' ||
          order.status === 'FULFILLED') &&
          hasUninvoicedLines &&
          onCreateInvoice && (
            <Button variant="secondary" onClick={onCreateInvoice} disabled={isBusy}>
              <FilePlus2 className="w-4 h-4 mr-2" />
              Create Invoice
            </Button>
          )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Order Line Items & Warehouse Reservations</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item / SKU</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">Ordered</TableHead>
                <TableHead className="text-right">Reserved</TableHead>
                <TableHead className="text-right">Fulfilled</TableHead>
                <TableHead className="text-right">Invoiced</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Line Total</TableHead>
                <TableHead className="text-right">Fulfillment</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(order.lines || []).map((line: any) => {
                const activeFul = (order.orderFulfillments || []).find(
                  (f: any) =>
                    f.status !== 'CANCELLED' &&
                    f.status !== 'COMPLETED' &&
                    (f.lines || []).some(
                      (fl: any) =>
                        fl.salesOrderLineId === line.id &&
                        Number(fl.requestedQuantity) -
                          Number(fl.issuedQuantity) -
                          Number(fl.cancelledQuantity) >
                          0
                    )
                );

                return (
                  <TableRow key={line.id}>
                    <TableCell>
                      <div className="font-medium">{line.itemName}</div>
                      <div className="text-xs text-muted-foreground font-mono">{line.itemSku}</div>
                    </TableCell>
                    <TableCell>{line.warehouseName}</TableCell>
                    <TableCell className="text-right font-mono">{line.orderedQuantity}</TableCell>
                    <TableCell className="text-right font-mono">{line.reservedQuantity}</TableCell>
                    <TableCell className="text-right font-mono">{line.fulfilledQuantity}</TableCell>
                    <TableCell className="text-right font-mono">{line.invoicedQuantity || '0.0000'}</TableCell>
                    <TableCell className="text-right font-mono">{line.unitPrice}</TableCell>
                    <TableCell className="text-right font-mono font-medium">{line.lineTotal}</TableCell>
                    <TableCell className="text-right">
                      {Number(line.remainingQuantity) <= 0 ? (
                        <Badge variant="secondary">Fulfilled</Badge>
                      ) : activeFul ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link
                            to="/fulfillment/orders/$fulfillmentId"
                            params={{ fulfillmentId: activeFul.id }}
                          >
                            <Package className="w-3.5 h-3.5 mr-1" />
                            {activeFul.fulfillmentNumber} ({activeFul.status})
                          </Link>
                        </Button>
                      ) : (order.status === 'CONFIRMED' ||
                          order.status === 'PROCESSING' ||
                          order.status === 'PARTIALLY_FULFILLED') ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link
                            to="/fulfillment/awaiting-fulfillment"
                            search={{ search: order.orderNumber }}
                          >
                            <Package className="w-3.5 h-3.5 mr-1" />
                            Allocate in Warehouse
                          </Link>
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Commercial Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <OrderTimeline order={order} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="w-4 h-4" />
              Linked Invoices
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(order.invoices || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No invoices issued yet.</p>
            ) : (
              (order.invoices || []).map((inv: any) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between p-2 rounded border text-sm"
                >
                  <Link
                    to="/sales/invoices/$invoiceId"
                    params={{ invoiceId: inv.id }}
                    className="font-mono text-primary hover:underline"
                  >
                    {inv.invoiceNumber}
                  </Link>
                  <div className="flex items-center gap-2">
                    <span className="font-mono">{inv.grandTotal}</span>
                    <Badge variant="outline">{inv.status}</Badge>
                    <Badge variant={inv.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
                      {inv.paymentStatus}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {order?.id && (
        <PermissionGate permission="sales.pricing.audit.view">
          <OrderPriceHistoryTab salesOrderId={String(order.id)} />
        </PermissionGate>
      )}
    </div>
  );
}
