import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Printer,
  RefreshCw,
  ShieldAlert,
  User,
  XCircle,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { RefundReceiptTemplate } from '@/modules/refunds/components/blocks/RefundReceiptTemplate';
import {
  RefundInventoryStatusBadge,
  RefundPaymentStatusBadge,
  RefundWorkflowStatusBadge,
} from '@/modules/refunds/components/ui/RefundStatusBadges';
import { getPosReturnDetailServerFn } from '../api/pos-returns.api';
import type { PosReturnDetailDTO } from '../types/pos.types';

export interface PosReturnDetailsPanelProps {
  returnId: string;
  currencySymbol: string;
  canNotify: boolean;
  onBack: () => void;
  onNotify?: (summary: {
    id: string;
    returnNumber: string;
    refundNumber?: string | null;
  }) => void;
}

const TERMINAL_REFUND_STATUSES = new Set([
  'COMPLETED',
  'CLOSED',
  'REJECTED',
  'CANCELLED',
]);
const TERMINAL_RETURN_STATUSES = new Set(['POSTED', 'REJECTED']);

function formatMoney(amount: string | number | null | undefined, symbol: string): string {
  const num = Number(amount ?? 0);
  return `${symbol}${Number.isFinite(num) ? num.toFixed(2) : '0.00'}`;
}

export function PosReturnDetailsPanel({
  returnId,
  currencySymbol,
  canNotify,
  onBack,
  onNotify,
}: PosReturnDetailsPanelProps) {
  const [showReceipt, setShowReceipt] = useState(false);
  const [receiptVariant, setReceiptVariant] = useState<'thermal' | 'a4'>('thermal');
  const [receiptLocale, setReceiptLocale] = useState<'en' | 'ar'>('en');

  const {
    data: detail,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery<PosReturnDetailDTO>({
    queryKey: ['pos-return-detail', returnId],
    queryFn: () =>
      getPosReturnDetailServerFn({ data: { returnId } }) as Promise<PosReturnDetailDTO>,
    refetchOnWindowFocus: true,
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-xs text-muted-foreground">
          Loading return &amp; refund details...
        </CardContent>
      </Card>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-3">
        <Button type="button" variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft className="me-1.5 h-3.5 w-3.5" />
          Back to Recent Returns
        </Button>
        <Alert variant="destructive">
          <ShieldAlert />
          <AlertTitle>Unable to load return details</AlertTitle>
          <AlertDescription>
            {error instanceof Error ? error.message : 'Return record not found.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const refund = detail.refundRequest;
  const isNotifiable = refund
    ? !TERMINAL_REFUND_STATUSES.has(refund.status)
    : !TERMINAL_RETURN_STATUSES.has(detail.status);

  const isRejectedOrCancelled = refund
    ? refund.status === 'REJECTED' || refund.status === 'CANCELLED'
    : detail.status === 'REJECTED';

  const rejectionMessage =
    detail.rejectionReason ||
    refund?.approvals?.find((a) => a.decision === 'REJECTED')?.comments ||
    refund?.statusHistory?.find(
      (h) => h.newStatus === 'REJECTED' || h.newStatus === 'CANCELLED'
    )?.changeReason ||
    null;

  const requestedAmount = refund?.totalAmount ?? detail.totalRefundAmount;
  const approvedAmount = refund?.approvedAmount ?? '0.0000';
  const refundedAmount = refund?.refundedAmount ?? (detail.isRefunded ? detail.totalRefundAmount : '0.0000');

  return (
    <div className="space-y-4">
      {/* Top Action Bar (Strictly Read-Only + Placeholder Notify) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={onBack}>
          <ArrowLeft className="me-1.5 h-3.5 w-3.5" />
          Back to Recent Returns
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {refund && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setShowReceipt((v) => !v)}
            >
              <Printer className="me-1.5 h-3.5 w-3.5" />
              {showReceipt ? 'Hide Receipt' : 'Receipt'}
            </Button>
          )}
          {canNotify && isNotifiable && onNotify && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-8 text-xs"
              onClick={() =>
                onNotify({
                  id: detail.id,
                  returnNumber: detail.returnNumber,
                  refundNumber: refund?.refundNumber ?? null,
                })
              }
            >
              <BellRing className="me-1.5 h-3.5 w-3.5" />
              Notify
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-xs"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw className={`me-1.5 h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Header Summary Card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-mono text-sm font-semibold">
                  {detail.returnNumber}
                </CardTitle>
                {refund && (
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {refund.refundNumber}
                  </Badge>
                )}
              </div>
              <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="font-mono">Invoice: {detail.originalInvoiceNumber}</span>
                <span className="inline-flex items-center gap-1">
                  <User className="h-3 w-3" />
                  {detail.customerName}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="h-3 w-3" />
                  {new Date(detail.returnDate).toLocaleDateString()}
                </span>
                {refund?.createdByName && <span>Created by: {refund.createdByName}</span>}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {refund ? (
                <>
                  <RefundWorkflowStatusBadge status={refund.status} />
                  <RefundPaymentStatusBadge status={refund.paymentStatus} />
                  <RefundInventoryStatusBadge status={refund.inventoryStatus} />
                </>
              ) : (
                <Badge variant={detail.status === 'POSTED' ? 'default' : 'secondary'}>
                  {detail.status}
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Financial Summary Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 dark:border-[#222d42] bg-slate-50/70 dark:bg-[#0b0e14]/70 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">Requested Amount</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                {formatMoney(requestedAmount, currencySymbol)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-[#222d42] bg-slate-50/70 dark:bg-[#0b0e14]/70 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">Approved Amount</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                {formatMoney(approvedAmount, currencySymbol)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-[#222d42] bg-slate-50/70 dark:bg-[#0b0e14]/70 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">Refunded Amount</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                {formatMoney(refundedAmount, currencySymbol)}
              </p>
            </div>
          </div>

          {isRejectedOrCancelled && (
            <Alert variant="destructive">
              <XCircle />
              <AlertTitle>
                Return {refund?.status === 'CANCELLED' ? 'Cancelled' : 'Rejected'}
              </AlertTitle>
              <AlertDescription>
                {rejectionMessage || 'This return/refund request was closed without payout.'}
              </AlertDescription>
            </Alert>
          )}

          {detail.exchange && (
            <div className="rounded-lg border border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <span>
                Exchange Replacement Invoice:{' '}
                <strong className="font-mono">{detail.exchange.replacementInvoiceNumber}</strong>
              </span>
              <span className="font-mono tabular-nums">
                Net Difference: {formatMoney(detail.exchange.netDifference, currencySymbol)}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Printable Receipt View */}
      {showReceipt && refund && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold">Refund Receipt</CardTitle>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() =>
                  setReceiptVariant((v) => (v === 'thermal' ? 'a4' : 'thermal'))
                }
              >
                <Printer className="me-1 h-3 w-3" />
                {receiptVariant === 'thermal' ? '80mm' : 'A4'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setReceiptLocale((l) => (l === 'en' ? 'ar' : 'en'))}
              >
                {receiptLocale === 'en' ? 'العربية' : 'EN'}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <RefundReceiptTemplate
              refund={refund}
              variant={receiptVariant}
              locale={receiptLocale}
            />
          </CardContent>
        </Card>
      )}

      {/* Returned Items Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">
            Returned Items ({detail.lines.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>Condition</TableHead>
                <TableHead>Disposition</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">Refund Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.lines.map((line) => (
                <TableRow key={line.id}>
                  <TableCell className="text-xs font-medium">{line.itemName}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {line.itemSku}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {Number(line.quantity).toFixed(2)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px]">
                      {line.condition}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {line.disposition}
                  </TableCell>
                  <TableCell className="text-xs">{line.destinationWarehouseName || '—'}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {formatMoney(line.refundLineTotal, currencySymbol)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Approvals & Payments Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {refund?.approvals && refund.approvals.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Approvals</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {refund.approvals.map((ap) => (
                <div
                  key={ap.id}
                  className="rounded-md border border-slate-200 dark:border-[#222d42] p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">Level {ap.approvalLevel}</span>
                    <Badge
                      variant={
                        ap.decision === 'APPROVED'
                          ? 'default'
                          : ap.decision === 'REJECTED'
                            ? 'destructive'
                            : 'secondary'
                      }
                      className="text-[10px]"
                    >
                      {ap.decision === 'APPROVED' && <CheckCircle2 className="me-1 h-3 w-3" />}
                      {ap.decision === 'REJECTED' && <XCircle className="me-1 h-3 w-3" />}
                      {ap.decision === 'PENDING' && <Clock className="me-1 h-3 w-3" />}
                      {ap.decision}
                    </Badge>
                  </div>
                  <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Approver:{' '}
                      {ap.approvedByName || ap.assignedApproverName || 'Pending assignment'}
                    </span>
                    {ap.decidedAt && (
                      <span>{new Date(ap.decidedAt).toLocaleString()}</span>
                    )}
                  </div>
                  {ap.comments && (
                    <p className="text-foreground/90 pt-0.5 italic">&ldquo;{ap.comments}&rdquo;</p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {((refund?.payments && refund.payments.length > 0) ||
          detail.refundTransactions.length > 0) && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                <CreditCard className="h-4 w-4 text-primary" />
                Payments
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {refund?.payments && refund.payments.length > 0
                ? refund.payments.map((pay) => (
                    <div
                      key={pay.id}
                      className="rounded-md border border-slate-200 dark:border-[#222d42] p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{pay.paymentMethod}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold tabular-nums">
                            {formatMoney(pay.amount, currencySymbol)}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {pay.status}
                          </Badge>
                        </div>
                      </div>
                      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono">
                          Ref: {pay.externalReference || '—'}
                        </span>
                        {pay.processedAt && (
                          <span>{new Date(pay.processedAt).toLocaleString()}</span>
                        )}
                      </div>
                    </div>
                  ))
                : detail.refundTransactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="rounded-md border border-slate-200 dark:border-[#222d42] p-2.5 text-xs flex items-center justify-between gap-2"
                    >
                      <span className="font-medium">{tx.paymentMethod ?? 'REFUND'}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatMoney(tx.amount, currencySymbol)}
                      </span>
                    </div>
                  ))}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Status History Timeline */}
      {refund?.statusHistory && refund.statusHistory.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Status History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {refund.statusHistory.map((hist) => (
              <div
                key={hist.id}
                className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/70 dark:border-[#222d42]/70 pb-2 last:border-b-0 last:pb-0 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 font-medium">
                    {hist.previousStatus && (
                      <>
                        <span className="text-muted-foreground">{hist.previousStatus}</span>
                        <span className="text-muted-foreground">→</span>
                      </>
                    )}
                    <span>{hist.newStatus}</span>
                  </div>
                  {hist.changeReason && (
                    <p className="text-muted-foreground">{hist.changeReason}</p>
                  )}
                </div>
                <div className="text-right text-[11px] text-muted-foreground">
                  {hist.changedByName && <div>{hist.changedByName}</div>}
                  <div>{new Date(hist.createdAt).toLocaleString()}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
