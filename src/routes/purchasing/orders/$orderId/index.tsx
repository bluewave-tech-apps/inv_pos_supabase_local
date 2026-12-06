/**
 * Purchase Order Details, Approval Actions & Audit Trail Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/orders/$orderId/index
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate } from '@/lib/i18n/format';
import {
  ArrowLeft,
  Warehouse as WarehouseIcon,
  Users,
  Calendar,
  CreditCard,
  Send,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Truck,
  FileEdit,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  getPurchaseOrderServerFn,
  submitPurchaseOrderServerFn,
  approvePurchaseOrderServerFn,
  rejectPurchaseOrderServerFn,
  returnPurchaseOrderForCorrectionServerFn,
  getPurchaseOrderRevisionsServerFn,
  reassignPurchaseOrderWarehouseServerFn,
} from '@/modules/purchasing/api/purchase-orders.api';
import {
  POApprovalDialog,
  PORejectionDialog,
  POReturnDialog,
} from '@/modules/purchasing/components/orders/POApprovalDialog';
import { POApprovalHistoryTimeline } from '@/modules/purchasing/components/orders/POApprovalHistoryTimeline';
import { POReturnedFeedbackBanner } from '@/modules/purchasing/components/orders/POReturnedFeedbackBanner';
import { PurchaseOrderFinancialSummary } from '@/modules/purchasing/components/orders/PurchaseOrderFinancialSummary';
import { PORevisionHistoryModal } from '@/modules/purchasing/components/orders/PORevisionHistoryModal';
import { VirtualTransitWarehouseBanner } from '@/modules/purchasing/components/receiving/VirtualTransitWarehouseBanner';
import { formatPurchasingError } from '@/modules/purchasing/utils/error-formatter';
import type { PurchaseOrderStatus } from '@/modules/purchasing/types/purchasing.types';

export const Route = createFileRoute('/purchasing/orders/$orderId/')({
  component: PurchaseOrderDetailPage,
});

function PurchaseOrderDetailPage() {
  const { t, i18n } = useTranslation('purchasing');
  const { orderId } = Route.useParams();
  const queryClient = useQueryClient();

  const [isApprovalOpen, setIsApprovalOpen] = useState(false);
  const [isRejectionOpen, setIsRejectionOpen] = useState(false);
  const [isReturnOpen, setIsReturnOpen] = useState(false);
  const [isRevisionHistoryOpen, setIsRevisionHistoryOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: po, isLoading } = useQuery({
    queryKey: ['purchase-order', orderId],
    queryFn: () => getPurchaseOrderServerFn({ data: orderId }),
  });

  const { data: revisions = [] } = useQuery({
    queryKey: ['purchase-order-revisions', orderId],
    queryFn: () => getPurchaseOrderRevisionsServerFn({ data: orderId }),
    enabled: Boolean(orderId),
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      setActionError(null);
      return await submitPurchaseOrderServerFn({
        data: { purchaseOrderId: orderId, comments: 'Submitted for managerial approval' },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (err: unknown) =>
      setActionError(formatPurchasingError(err, t('orders.errSubmitFailed'))),
  });

  const reassignWarehouseMutation = useMutation({
    mutationFn: async (warehouseId: string) => {
      setActionError(null);
      return await reassignPurchaseOrderWarehouseServerFn({
        data: {
          purchaseOrderId: orderId,
          warehouseId,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-receipts'] });
    },
    onError: (err: unknown) =>
      setActionError(formatPurchasingError(err, t('orders.errReassignFailed'))),
  });

  const approveMutation = useMutation({
    mutationFn: async (comments: string) => {
      setActionError(null);
      return await approvePurchaseOrderServerFn({
        data: { purchaseOrderId: orderId, comments },
      });
    },
    onSuccess: () => {
      setIsApprovalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['purchase-order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (err: unknown) =>
      setActionError(formatPurchasingError(err, t('orders.errApproveFailed'))),
  });

  const rejectMutation = useMutation({
    mutationFn: async (rejectionReason: string) => {
      setActionError(null);
      return await rejectPurchaseOrderServerFn({
        data: { purchaseOrderId: orderId, rejectionReason },
      });
    },
    onSuccess: () => {
      setIsRejectionOpen(false);
      queryClient.invalidateQueries({ queryKey: ['purchase-order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (err: unknown) =>
      setActionError(formatPurchasingError(err, t('orders.errRejectFailed'))),
  });

  const returnMutation = useMutation({
    mutationFn: async (comments: string) => {
      setActionError(null);
      return await returnPurchaseOrderForCorrectionServerFn({
        data: { purchaseOrderId: orderId, comments },
      });
    },
    onSuccess: () => {
      setIsReturnOpen(false);
      queryClient.invalidateQueries({ queryKey: ['purchase-order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (err: unknown) =>
      setActionError(formatPurchasingError(err, t('orders.errReturnFailed'))),
  });

  if (isLoading || !po) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        {t('orders.loadingDetails')}
      </div>
    );
  }

  const getStatusBadge = (status: PurchaseOrderStatus) => {
    switch (status) {
      case 'DRAFT':
        return <Badge variant="outline" className="bg-muted text-muted-foreground">{t('status.DRAFT')}</Badge>;
      case 'PENDING_APPROVAL':
        return <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-200">{t('status.PENDING_APPROVAL')}</Badge>;
      case 'APPROVED':
        return <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-200">{t('status.APPROVED')}</Badge>;
      case 'PARTIALLY_RECEIVED':
        return <Badge variant="outline" className="bg-purple-500/10 text-purple-600 border-purple-200">{t('status.PARTIALLY_RECEIVED')}</Badge>;
      case 'FULLY_RECEIVED':
        return <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-200">{t('status.FULLY_RECEIVED')}</Badge>;
      case 'REJECTED':
        return <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">{t('status.REJECTED')}</Badge>;
      case 'CLOSED':
        return <Badge variant="outline" className="bg-gray-500/10 text-gray-600 border-gray-200">{t('status.CLOSED')}</Badge>;
      default:
        return <Badge variant="outline">{t(`status.${status}`, { defaultValue: status })}</Badge>;
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Navigation & Status */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/purchasing/orders">
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground font-mono">
                {po.poNumber}
              </h1>
              {po.revisionNumber > 1 ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 text-xs gap-1 py-0 px-2 text-primary"
                  onClick={() => setIsRevisionHistoryOpen(true)}
                >
                  {t('orders.revisionHistoryBtn', { rev: po.revisionNumber })}
                </Button>
              ) : null}
              {getStatusBadge(po.status)}
            </div>
            <p className="text-sm text-muted-foreground">
              {t('orders.createdOnBy', {
                date: formatLocaleDate(po.orderDate, i18n.language),
                author: po.createdByName || t('common.system'),
              })}
            </p>
          </div>
        </div>

        {/* Workflow Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {po.status === 'DRAFT' && (
            <>
              <Link to="/purchasing/orders/$orderId/edit" params={{ orderId: po.id }}>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex items-center gap-1.5"
                >
                  <FileEdit className="w-4 h-4" />
                  {t('orders.editDraft')}
                </Button>
              </Link>
              <Button
                size="sm"
                onClick={() => submitMutation.mutate()}
                disabled={submitMutation.isPending}
                className="flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                {submitMutation.isPending ? t('orders.submitting') : t('orders.submitForApproval')}
              </Button>
            </>
          )}

          {po.status === 'PENDING_APPROVAL' && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsReturnOpen(true)}
                className="flex items-center gap-1.5 text-amber-600 border-amber-300"
              >
                <RotateCcw className="w-4 h-4" />
                {t('orders.returnForCorrection')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsRejectionOpen(true)}
                className="flex items-center gap-1.5 text-destructive border-destructive/30"
              >
                <XCircle className="w-4 h-4" />
                {t('orders.rejectOrder')}
              </Button>
              <Button
                size="sm"
                onClick={() => setIsApprovalOpen(true)}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <CheckCircle2 className="w-4 h-4" />
                {t('orders.approveOrder')}
              </Button>
            </>
          )}

          {(po.status === 'APPROVED' || po.status === 'PARTIALLY_RECEIVED') &&
            (po.isVirtualTransitWarehouse ? (
              <Button
                size="sm"
                disabled
                title={t('orders.virtualTransitReceiveDisabled')}
                className="flex items-center gap-1.5"
              >
                <Truck className="w-4 h-4" />
                {t('orders.receiveGoodsAtDock')}
              </Button>
            ) : (
              <Link to="/purchasing/receipts/create" search={{ orderId: po.id }}>
                <Button size="sm" className="flex items-center gap-1.5 bg-primary text-primary-foreground">
                  <Truck className="w-4 h-4" />
                  {t('orders.receiveGoodsAtDock')}
                </Button>
              </Link>
            ))}
        </div>
      </div>

      {actionError && (
        <div className="p-4 rounded-md border border-destructive/30 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <POReturnedFeedbackBanner
        status={po.status}
        approvals={po.approvals}
        orderId={po.id}
        showEditLink
      />

      {po.isVirtualTransitWarehouse &&
        ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(po.status) && (
          <VirtualTransitWarehouseBanner
            branchId={po.branchId}
            branchName={po.branchName}
            currentWarehouseName={po.warehouseName}
            entityLabel="ORDER"
            onReassignWarehouse={async (newWhId) => {
              await reassignWarehouseMutation.mutateAsync(newWhId);
            }}
            isReassigning={reassignWarehouseMutation.isPending}
          />
        )}

      {/* Header Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-card">
          <CardContent className="pt-4 space-y-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Users className="w-3.5 h-3.5" /> {t('orders.cardSupplier')}
            </span>
            <Link
              to="/suppliers/$supplierId"
              params={{ supplierId: po.supplierId }}
              className="font-semibold text-foreground hover:text-primary transition-colors inline-flex items-center gap-1.5 group"
            >
              <span>{po.supplierName}</span>
              <ExternalLink className="w-3 h-3 text-muted-foreground group-hover:text-primary transition-colors rtl:scale-x-[-1]" />
            </Link>
            <div className="text-xs font-mono text-muted-foreground">{po.supplierCode}</div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardContent className="pt-4 space-y-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <WarehouseIcon className="w-3.5 h-3.5" /> {t('orders.cardWarehouseBranch')}
            </span>
            <div className="font-semibold text-foreground">{po.warehouseName}</div>
            <div className="text-xs text-muted-foreground">{po.branchName}</div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardContent className="pt-4 space-y-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> {t('orders.cardDeliveryDate')}
            </span>
            <div className="font-semibold text-foreground font-mono">
              {po.expectedDeliveryDate ? formatLocaleDate(po.expectedDeliveryDate, i18n.language) : t('orders.notSpecified')}
            </div>
            <div className="text-xs text-muted-foreground">
              {t('orders.orderDateMeta', { date: formatLocaleDate(po.orderDate, i18n.language) })}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardContent className="pt-4 space-y-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <CreditCard className="w-3.5 h-3.5" /> {t('orders.cardPaymentTerms')}
            </span>
            <div className="font-semibold text-foreground">{po.paymentTerms || t('orders.standardTerms')}</div>
            <div className="text-xs text-muted-foreground">
              {po.referenceNumber ? t('orders.refMeta', { ref: po.referenceNumber }) : t('orders.noRef')}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Order Lines Table */}
      <Card className="overflow-hidden">
        <CardHeader className="pb-3 border-b">
          <CardTitle className="text-base font-semibold">{t('orders.orderedLinesTitle')}</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-12 text-center">#</TableHead>
                <TableHead>{t('orders.colProductDesc')}</TableHead>
                <TableHead>{t('orders.colUom')}</TableHead>
                <TableHead className="text-end">{t('orders.colOrdered')}</TableHead>
                <TableHead className="text-end">{t('orders.colOrderedBase')}</TableHead>
                <TableHead className="text-end">{t('orders.colReceivedBase')}</TableHead>
                <TableHead className="text-end">{t('orders.colRemainingBase')}</TableHead>
                <TableHead className="text-end">{t('orders.colUnitPrice')}</TableHead>
                <TableHead className="text-end">{t('orders.colTotal')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {po.lines.map((line) => (
                <TableRow key={line.id}>
                  <TableCell className="text-center font-mono text-xs text-muted-foreground">
                    {line.lineNumber}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{line.productName}</div>
                    <div className="text-xs font-mono text-muted-foreground">{line.sku}</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{line.purchaseUomName}</div>
                    {Number(line.conversionFactor) !== 1 && (
                      <div className="text-xs text-muted-foreground font-mono">
                        {t('orders.factorBaseTag', { factor: line.conversionFactor })}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-end font-mono font-medium">
                    {Number(line.orderedQuantity).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-end font-mono text-muted-foreground text-xs">
                    {Number(line.orderedBaseQuantity).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-end font-mono font-semibold text-emerald-600">
                    {Number(line.receivedBaseQuantity).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-end font-mono font-bold text-primary">
                    {Number(line.remainingBaseQuantity).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-end font-mono">
                    {Number(line.unitPrice).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-end font-mono font-semibold text-foreground">
                    {Number(line.lineTotal).toFixed(2)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Financial Summary & Audit Trail */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <POApprovalHistoryTimeline events={po.approvals ?? []} />

        <div>
          <PurchaseOrderFinancialSummary
            subtotal={po.subtotal}
            discountAmount={po.discountAmount}
            taxAmount={po.taxAmount}
            grandTotal={po.grandTotal}
            currencyCode={po.currencyCode || 'EGP'}
            linesCount={po.lines.length}
          />
        </div>
      </div>

      {/* Dialogs */}
      <POApprovalDialog
        isOpen={isApprovalOpen}
        onClose={() => setIsApprovalOpen(false)}
        onConfirm={(comments) => approveMutation.mutate(comments)}
        poNumber={po.poNumber}
        isSubmitting={approveMutation.isPending}
      />

      <PORejectionDialog
        isOpen={isRejectionOpen}
        onClose={() => setIsRejectionOpen(false)}
        onConfirm={(reason) => rejectMutation.mutate(reason)}
        poNumber={po.poNumber}
        isSubmitting={rejectMutation.isPending}
      />

      <POReturnDialog
        isOpen={isReturnOpen}
        onClose={() => setIsReturnOpen(false)}
        onConfirm={(comments) => returnMutation.mutate(comments)}
        poNumber={po.poNumber}
        isSubmitting={returnMutation.isPending}
      />

      <PORevisionHistoryModal
        isOpen={isRevisionHistoryOpen}
        onClose={() => setIsRevisionHistoryOpen(false)}
        revisions={revisions}
        poNumber={po.poNumber}
      />
    </div>
  );
}
