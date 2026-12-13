/**
 * Sales Order Detail View Component
 * Feature: 016-sales-management (T026)
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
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
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';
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
  const { t, i18n } = useTranslation('sales');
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
            <strong>{t('orders.detail.creditHoldAlertTitle')}</strong>{' '}
            {t('orders.detail.creditHoldAlertBody')}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t('orders.detail.kpiOrderStatus')}</div>
            <div className="mt-1 flex items-center gap-2">
              <Badge>{translateSalesEnum(t, 'orderStatus', order.status)}</Badge>
              {order.salesTypeName && <Badge variant="outline">{order.salesTypeName}</Badge>}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t('orders.detail.kpiFulfillment')}</div>
            <div className="mt-1">
              <Badge variant="outline">
                {translateSalesEnum(
                  t,
                  'fulfillmentRollupStatus',
                  order.fulfillmentStatus || 'UNFULFILLED'
                )}
              </Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">
              {t('orders.detail.kpiPaymentStatus')}
            </div>
            <div className="mt-1">
              <Badge variant={order.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
                {translateSalesEnum(t, 'paymentStatus', order.paymentStatus || 'UNPAID')}
              </Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t('orders.detail.kpiGrandTotal')}</div>
            <div className="mt-1 text-xl font-bold font-mono">
              {formatLocaleCurrency(order.grandTotal, 'EGP', i18n.language)}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(order.status === 'DRAFT' ||
          (order.status === 'PENDING_APPROVAL' && order.approvalStatus === 'APPROVED')) &&
          onConfirm && (
            <Button onClick={onConfirm} disabled={isBusy}>
              <CheckCircle2 className="w-4 h-4 me-2" />
              {t('orders.detail.confirmReserveStock')}
            </Button>
          )}

        {pendingApproval && onApprove && (
          <>
            <Button
              variant="default"
              onClick={() => onApprove(pendingApproval.id, 'APPROVED')}
              disabled={isBusy}
            >
              <ShieldCheck className="w-4 h-4 me-2" />
              {t('orders.detail.approveException')}
            </Button>
            <Button
              variant="outline"
              onClick={() => onApprove(pendingApproval.id, 'REJECTED')}
              disabled={isBusy}
            >
              {t('orders.detail.rejectException')}
            </Button>
          </>
        )}

        {order.status !== 'CANCELLED' &&
          order.status !== 'FULFILLED' &&
          order.status !== 'COMPLETED' &&
          onCancel && (
            <Button variant="destructive" onClick={onCancel} disabled={isBusy}>
              <XCircle className="w-4 h-4 me-2" />
              {t('orders.detail.cancelOrder')}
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
                <Package className="w-4 h-4 me-2" />
                {t('orders.detail.processFulfillment')}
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
              <FilePlus2 className="w-4 h-4 me-2" />
              {t('orders.detail.createInvoice')}
            </Button>
          )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('orders.detail.linesHeading')}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('orders.detail.colItemSku')}</TableHead>
                <TableHead>{t('orders.detail.colWarehouse')}</TableHead>
                <TableHead className="text-end">{t('orders.detail.colOrdered')}</TableHead>
                <TableHead className="text-end">{t('orders.detail.colReserved')}</TableHead>
                <TableHead className="text-end">{t('orders.detail.colFulfilled')}</TableHead>
                <TableHead className="text-end">{t('orders.detail.colInvoiced')}</TableHead>
                <TableHead className="text-end">{t('orders.detail.colUnitPrice')}</TableHead>
                <TableHead className="text-end">{t('orders.detail.colLineTotal')}</TableHead>
                <TableHead className="text-end">{t('orders.detail.colFulfillment')}</TableHead>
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
                    <TableCell className="text-end font-mono">
                      {formatLocaleNumber(line.orderedQuantity, i18n.language)}
                    </TableCell>
                    <TableCell className="text-end font-mono">
                      {formatLocaleNumber(line.reservedQuantity, i18n.language)}
                    </TableCell>
                    <TableCell className="text-end font-mono">
                      {formatLocaleNumber(line.fulfilledQuantity, i18n.language)}
                    </TableCell>
                    <TableCell className="text-end font-mono">
                      {formatLocaleNumber(line.invoicedQuantity || '0.0000', i18n.language)}
                    </TableCell>
                    <TableCell className="text-end font-mono">
                      {formatLocaleCurrency(line.unitPrice, 'EGP', i18n.language)}
                    </TableCell>
                    <TableCell className="text-end font-mono font-medium">
                      {formatLocaleCurrency(line.lineTotal, 'EGP', i18n.language)}
                    </TableCell>
                    <TableCell className="text-end">
                      {Number(line.remainingQuantity) <= 0 ? (
                        <Badge variant="secondary">{t('orders.detail.fulfilledBadge')}</Badge>
                      ) : activeFul ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link
                            to="/fulfillment/orders/$fulfillmentId"
                            params={{ fulfillmentId: activeFul.id }}
                          >
                            <Package className="w-3.5 h-3.5 me-1" />
                            {activeFul.fulfillmentNumber} (
                            {translateSalesEnum(t, 'fulfillmentStatus', activeFul.status)})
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
                            <Package className="w-3.5 h-3.5 me-1" />
                            {t('orders.detail.allocateInWarehouse')}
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
            <CardTitle className="text-base">{t('orders.detail.timelineHeading')}</CardTitle>
          </CardHeader>
          <CardContent>
            <OrderTimeline order={order} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="w-4 h-4" />
              {t('orders.detail.linkedInvoicesHeading')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(order.invoices || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('orders.detail.noInvoicesIssued')}
              </p>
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
                    <span className="font-mono">
                      {formatLocaleCurrency(inv.grandTotal, 'EGP', i18n.language)}
                    </span>
                    <Badge variant="outline">
                      {translateSalesEnum(t, 'invoiceStatus', inv.status)}
                    </Badge>
                    <Badge variant={inv.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
                      {translateSalesEnum(t, 'paymentStatus', inv.paymentStatus)}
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
