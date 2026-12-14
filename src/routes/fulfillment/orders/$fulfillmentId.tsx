/**
 * Fulfillment Order Details Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T077
 * @module routes/fulfillment/orders/$fulfillmentId
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { formatLocaleDate, formatLocaleDateTime } from '@/lib/i18n/format';
import { translateFulfillmentEnum } from '@/modules/fulfillment/utils/fulfillment-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getFulfillmentByIdFn } from '@/modules/fulfillment/api/fulfillment-allocation.server';
import { createPickingTaskFn } from '@/modules/fulfillment/api/fulfillment-picking.server';
import { CreateShipmentModal } from '@/modules/fulfillment/components/shipments/CreateShipmentModal';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Package,
  Layers,
  Truck,
  ArrowLeft,
  Calendar,
  Warehouse,
  History,
  ClipboardCheck,
  ShieldCheck,
  Box,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';

export const Route = createFileRoute('/fulfillment/orders/$fulfillmentId')({
  component: FulfillmentDetailsPage,
  errorComponent: FulfillmentErrorBoundary,
});

function FulfillmentDetailsPage() {
  const { t, i18n } = useTranslation('fulfillment');
  const { fulfillmentId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const companyId = '1';
  const [isShipmentModalOpen, setIsShipmentModalOpen] = useState(false);

  const {
    data: fulfillment,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['fulfillment-detail', companyId, fulfillmentId],
    queryFn: () =>
      getFulfillmentByIdFn({
        data: {
          id: fulfillmentId,
          companyId,
        },
      }),
  });

  const createPickingTaskMutation = useMutation({
    mutationFn: () =>
      createPickingTaskFn({
        data: {
          data: {
            companyId,
            fulfillmentId,
          },
        },
      }),
    onSuccess: (task) => {
      toast.success(
        t('pages.orderDetail.toasts.pickingCreated', { taskNumber: task.taskNumber })
      );
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['picking-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-picking-ready'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-allocation'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : t('pages.orderDetail.toasts.pickingCreateError')
      );
    },
  });

  if (isLoading) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        {t('pages.orderDetail.loading')}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="flex items-center justify-center gap-2 text-lg font-semibold text-destructive">
          <AlertTriangle className="w-5 h-5" />
          {t('pages.orderDetail.loadErrorTitle')}
        </div>
        <p className="text-sm text-muted-foreground">
          {error instanceof Error
            ? error.message
            : t('pages.orderDetail.loadErrorFallback')}
        </p>
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
            <RefreshCw className="w-4 h-4" /> {t('pages.orderDetail.retry')}
          </Button>
          <Link to="/fulfillment/orders">
            <Button variant="ghost" size="sm">
              {t('pages.orderDetail.backToOrders')}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!fulfillment) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="text-lg font-semibold text-destructive">
          {t('pages.orderDetail.notFound')}
        </div>
        <Link to="/fulfillment/orders">
          <Button variant="outline" size="sm">
            {t('pages.orderDetail.backToOrders')}
          </Button>
        </Link>
      </div>
    );
  }

  const canCreatePickingTask =
    fulfillment.status === 'RESERVED' ||
    fulfillment.status === 'ALLOCATED' ||
    fulfillment.status === 'PARTIALLY_FULFILLED';

  const canPack =
    fulfillment.status === 'QUALITY_PASSED' ||
    fulfillment.status === 'PACKING' ||
    (fulfillment.status === 'PICKED' && !fulfillment.requireQualityInspection);

  const canCreateShipment =
    fulfillment.status === 'PACKED' ||
    (fulfillment.packagesCount > 0 && fulfillment.shipmentsCount === 0 && fulfillment.status !== 'CANCELLED');

  const getLineStatusBadge = (line: (typeof fulfillment.lines)[number]) => {
    if (Number(line.issuedQuantity) >= Number(line.requestedQuantity) && Number(line.requestedQuantity) > 0) {
      return (
        <Badge className="bg-emerald-600 text-white text-[10px]">
          {t('pages.orderDetail.lines.badges.issued')}
        </Badge>
      );
    }
    if (Number(line.packedQuantity) > 0) {
      return (
        <Badge className="bg-indigo-600 text-white text-[10px]">
          {t('pages.orderDetail.lines.badges.packed')}
        </Badge>
      );
    }
    if (Number(line.acceptedQuantity) > 0) {
      return (
        <Badge className="bg-teal-600 text-white text-[10px]">
          {t('pages.orderDetail.lines.badges.qcPassed')}
        </Badge>
      );
    }
    if (Number(line.pickedQuantity) >= Number(line.requestedQuantity) && Number(line.requestedQuantity) > 0) {
      return (
        <Badge className="bg-emerald-600 text-white text-[10px]">
          {t('pages.orderDetail.lines.badges.fullyPicked')}
        </Badge>
      );
    }
    if (Number(line.pickedQuantity) > 0) {
      return (
        <Badge className="bg-amber-600 text-white text-[10px]">
          {t('pages.orderDetail.lines.badges.partiallyPicked')}
        </Badge>
      );
    }
    if (Number(line.reservedQuantity) > 0) {
      return (
        <Badge variant="secondary" className="text-[10px]">
          {t('pages.orderDetail.lines.badges.reserved')}
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-[10px]">
        {t('pages.orderDetail.lines.badges.pending')}
      </Badge>
    );
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b">
        <div className="flex items-center gap-3">
          <Link to="/fulfillment/orders">
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            </Button>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight" dir="ltr">
                {fulfillment.fulfillmentNumber}
              </h1>
              <Badge className="text-xs">
                {translateFulfillmentEnum(t, 'statuses', fulfillment.status)}
              </Badge>
              <Badge variant="outline" className="text-xs">
                {t('pages.orderDetail.priorityBadge', {
                  priority: translateFulfillmentEnum(t, 'priorities', fulfillment.priority),
                })}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('pages.orderDetail.salesOrderLabel')}{' '}
              <Link
                to="/sales/orders/$orderId"
                params={{ orderId: fulfillment.salesOrderId }}
                className="font-mono text-primary hover:underline"
                dir="ltr"
              >
                {fulfillment.salesOrderNumber}
              </Link>
              {fulfillment.customerName
                ? t('pages.orderDetail.customerSegment', { name: fulfillment.customerName })
                : ''}
              {t('pages.orderDetail.sourceSegment', {
                source: fulfillment.sourceChannel || t('common.direct'),
              })}
            </p>
          </div>
        </div>

        {/* Contextual Workflow Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {canCreatePickingTask && (
            <Button
              size="sm"
              className="gap-1.5"
              disabled={createPickingTaskMutation.isPending}
              onClick={() => createPickingTaskMutation.mutate()}
            >
              <ClipboardCheck className="w-4 h-4" />
              {createPickingTaskMutation.isPending
                ? t('pages.orderDetail.creatingTask')
                : t('pages.orderDetail.createPickingTask')}
            </Button>
          )}

          {fulfillment.status === 'PICKING' && (
            <Button size="sm" asChild className="gap-1.5">
              <Link to="/fulfillment/picking">
                <ClipboardCheck className="w-4 h-4" />
                {t('pages.orderDetail.goToPickingQueue')}
              </Link>
            </Button>
          )}

          {fulfillment.status === 'PICKED' && fulfillment.requireQualityInspection && (
            <Button size="sm" asChild className="gap-1.5">
              <Link to="/fulfillment/quality" search={{ fulfillmentId: fulfillment.id }}>
                <ShieldCheck className="w-4 h-4" />
                {t('pages.orderDetail.inspectQuality')}
              </Link>
            </Button>
          )}

          {fulfillment.status === 'PICKED' && !fulfillment.requireQualityInspection && (
            <Button size="sm" variant="outline" asChild className="gap-1.5">
              <Link to="/fulfillment/quality" search={{ fulfillmentId: fulfillment.id }}>
                <ShieldCheck className="w-4 h-4" />
                {t('pages.orderDetail.inspectQualityOptional')}
              </Link>
            </Button>
          )}

          {fulfillment.status === 'QUALITY_FAILED' && (
            <Button size="sm" variant="destructive" asChild className="gap-1.5">
              <Link to="/fulfillment/quality" search={{ fulfillmentId: fulfillment.id }}>
                <ShieldCheck className="w-4 h-4" />
                {t('pages.orderDetail.reviewOverrideQuality')}
              </Link>
            </Button>
          )}

          {canPack && (
            <Button size="sm" asChild className="gap-1.5">
              <Link to="/fulfillment/packing" search={{ fulfillmentId: fulfillment.id }}>
                <Box className="w-4 h-4" />
                {t('pages.orderDetail.openPackingStation')}
              </Link>
            </Button>
          )}

          {canCreateShipment && (
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => setIsShipmentModalOpen(true)}
            >
              <Truck className="w-4 h-4" />
              {t('pages.orderDetail.createShipment')}
            </Button>
          )}

          {fulfillment.shipmentsCount > 0 && (
            <Button size="sm" variant="outline" asChild className="gap-1.5">
              <Link to="/fulfillment/shipments">
                <Truck className="w-4 h-4" />
                {t('pages.orderDetail.viewShipments', {
                  count: fulfillment.shipmentsCount,
                })}
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Meta Info Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">
              {t('pages.orderDetail.meta.warehouse')}
            </span>
            <div className="font-semibold text-sm flex items-center gap-1.5">
              <Warehouse className="w-4 h-4 text-primary" />
              {fulfillment.warehouseName}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">
              {t('pages.orderDetail.meta.branch')}
            </span>
            <div className="font-semibold text-sm">
              {fulfillment.branchName}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">
              {t('pages.orderDetail.meta.packages')}
            </span>
            <div className="font-semibold text-sm flex items-center gap-1.5">
              <Package className="w-4 h-4 text-indigo-600" />
              {t('pages.orderDetail.meta.parcelsPacked', {
                count: fulfillment.packagesCount,
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">
              {t('pages.orderDetail.meta.createdDate')}
            </span>
            <div className="font-semibold text-sm flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              {formatLocaleDate(fulfillment.createdAt, i18n.language)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Line Items Table */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" />
            {t('pages.orderDetail.lines.title')}
          </CardTitle>
          <CardDescription>
            {t('pages.orderDetail.lines.desc')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('pages.orderDetail.lines.itemSku')}</TableHead>
                  <TableHead>{t('pages.orderDetail.lines.uom')}</TableHead>
                  <TableHead className="text-end">{t('pages.orderDetail.lines.requested')}</TableHead>
                  <TableHead className="text-end">{t('pages.orderDetail.lines.reserved')}</TableHead>
                  <TableHead className="text-end">{t('pages.orderDetail.lines.picked')}</TableHead>
                  <TableHead className="text-end">{t('pages.orderDetail.lines.accepted')}</TableHead>
                  <TableHead className="text-end">{t('pages.orderDetail.lines.packed')}</TableHead>
                  <TableHead className="text-end">{t('pages.orderDetail.lines.issued')}</TableHead>
                  <TableHead className="text-end">{t('pages.orderDetail.lines.status')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fulfillment.lines?.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell className="font-mono text-xs font-medium">
                      {line.productName ||
                        t('common.itemFallback', { id: line.inventoryItemId })}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {line.unitOfMeasureName}
                    </TableCell>
                    <TableCell className="text-end font-mono text-xs">
                      {line.requestedQuantity}
                    </TableCell>
                    <TableCell className="text-end font-mono text-xs">
                      {line.reservedQuantity}
                    </TableCell>
                    <TableCell className="text-end font-mono text-xs">
                      {line.pickedQuantity}
                    </TableCell>
                    <TableCell className="text-end font-mono text-xs">
                      {line.acceptedQuantity}
                    </TableCell>
                    <TableCell className="text-end font-mono text-xs">
                      {line.packedQuantity}
                    </TableCell>
                    <TableCell className="text-end font-mono text-xs">
                      {line.issuedQuantity}
                    </TableCell>
                    <TableCell className="text-end">
                      {getLineStatusBadge(line)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Linked Tasks, Packages, Shipments & Status History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-primary" />
              {t('pages.orderDetail.pickingTasks.title', {
                count: fulfillment.pickingTasksCount,
              })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {fulfillment.pickingTasks.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t('pages.orderDetail.pickingTasks.empty')}
              </p>
            ) : (
              <div className="space-y-2">
                {fulfillment.pickingTasks.map((pt) => (
                  <div key={pt.id} className="flex items-center justify-between p-2 rounded border text-xs">
                    <span className="font-mono font-medium" dir="ltr">
                      {pt.taskNumber}
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {translateFulfillmentEnum(t, 'pickingStatuses', pt.status)}
                      </Badge>
                      <Link to="/fulfillment/picking" className="text-primary hover:underline">
                        {t('pages.orderDetail.pickingTasks.openQueue')}
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Truck className="w-4 h-4 text-primary" />
              {t('pages.orderDetail.packagesShipments.title', {
                pkgCount: fulfillment.packagesCount,
                shipCount: fulfillment.shipmentsCount,
              })}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {fulfillment.packages.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">
                  {t('pages.orderDetail.packagesShipments.packagesHeading')}
                </div>
                {fulfillment.packages.map((pkg) => (
                  <div key={pkg.id} className="flex items-center justify-between p-2 rounded border text-xs">
                    <div>
                      <span className="font-mono font-medium" dir="ltr">
                        {pkg.packageNumber}
                      </span>
                      <span className="ms-2 text-muted-foreground font-mono" dir="ltr">
                        {pkg.packageBarcode}
                      </span>
                    </div>
                    <Badge variant={pkg.isLocked ? 'secondary' : 'outline'} className="text-[10px]">
                      {translateFulfillmentEnum(t, 'packageTypes', pkg.packageType)}
                      {pkg.isLocked
                        ? t('pages.orderDetail.packagesShipments.lockedSuffix')
                        : ''}
                    </Badge>
                  </div>
                ))}
              </div>
            )}

            {fulfillment.shipments.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">
                  {t('pages.orderDetail.packagesShipments.shipmentsHeading')}
                </div>
                {fulfillment.shipments.map((shp) => (
                  <div key={shp.id} className="flex items-center justify-between p-2 rounded border text-xs">
                    <div>
                      <span className="font-mono font-medium" dir="ltr">
                        {shp.shipmentNumber}
                      </span>
                      {shp.pickupVerificationCode && (
                        <span className="ms-2 text-muted-foreground font-mono" dir="ltr">
                          {t('pages.orderDetail.packagesShipments.codePrefix', {
                            code: shp.pickupVerificationCode,
                          })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {translateFulfillmentEnum(t, 'statuses', shp.status)}
                      </Badge>
                      <Link to="/fulfillment/dispatch" className="text-primary hover:underline">
                        {t('pages.orderDetail.packagesShipments.dispatchLink')}
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t('pages.orderDetail.packagesShipments.noShipments')}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {fulfillment.statusHistory.length > 0 && (
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              {t('pages.orderDetail.statusHistory.title')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {fulfillment.statusHistory.map((sh) => (
                <div key={sh.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 p-2 rounded border text-xs">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">
                      {translateFulfillmentEnum(t, 'statuses', sh.previousStatus)}
                    </Badge>
                    <span className="inline-block rtl:rotate-180">→</span>
                    <Badge className="text-[10px]">
                      {translateFulfillmentEnum(t, 'statuses', sh.newStatus)}
                    </Badge>
                    <span className="font-medium">{sh.operationType}</span>
                    {sh.reason && <span className="text-muted-foreground">— {sh.reason}</span>}
                  </div>
                  <span className="text-muted-foreground font-mono">
                    {formatLocaleDateTime(sh.createdAt, i18n.language)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <CreateShipmentModal
        isOpen={isShipmentModalOpen}
        fulfillmentId={fulfillment.id}
        fulfillmentNumber={fulfillment.fulfillmentNumber}
        companyId={companyId}
        defaultAddress={fulfillment.defaultShippingAddress}
        onClose={() => setIsShipmentModalOpen(false)}
        onCreated={() => {
          refetch();
          navigate({ to: '/fulfillment/shipments' });
        }}
      />
    </div>
  );
}
