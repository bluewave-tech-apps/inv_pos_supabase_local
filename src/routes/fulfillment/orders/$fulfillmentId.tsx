/**
 * Fulfillment Order Details Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T077
 * @module routes/fulfillment/orders/$fulfillmentId
 */

import React, { useState } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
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
});

function FulfillmentDetailsPage() {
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
      toast.success(`Picking task ${task.taskNumber} created`);
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['picking-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-picking-ready'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-allocation'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create picking task');
    },
  });

  if (isLoading) {
    return <div className="p-8 text-center text-muted-foreground">Loading fulfillment details...</div>;
  }

  if (isError) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="flex items-center justify-center gap-2 text-lg font-semibold text-destructive">
          <AlertTriangle className="w-5 h-5" />
          Failed to Load Fulfillment
        </div>
        <p className="text-sm text-muted-foreground">
          {error instanceof Error ? error.message : 'Unexpected error while fetching fulfillment.'}
        </p>
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
            <RefreshCw className="w-4 h-4" /> Retry
          </Button>
          <Link to="/fulfillment/orders">
            <Button variant="ghost" size="sm">Back to Orders</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!fulfillment) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="text-lg font-semibold text-destructive">Fulfillment Not Found</div>
        <Link to="/fulfillment/orders">
          <Button variant="outline" size="sm">Back to Orders</Button>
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
      return <Badge className="bg-emerald-600 text-white text-[10px]">Issued</Badge>;
    }
    if (Number(line.packedQuantity) > 0) {
      return <Badge className="bg-indigo-600 text-white text-[10px]">Packed</Badge>;
    }
    if (Number(line.acceptedQuantity) > 0) {
      return <Badge className="bg-teal-600 text-white text-[10px]">QC Passed</Badge>;
    }
    if (Number(line.pickedQuantity) >= Number(line.requestedQuantity) && Number(line.requestedQuantity) > 0) {
      return <Badge className="bg-emerald-600 text-white text-[10px]">Fully Picked</Badge>;
    }
    if (Number(line.pickedQuantity) > 0) {
      return <Badge className="bg-amber-600 text-white text-[10px]">Partially Picked</Badge>;
    }
    if (Number(line.reservedQuantity) > 0) {
      return <Badge variant="secondary" className="text-[10px]">Reserved</Badge>;
    }
    return <Badge variant="outline" className="text-[10px]">Pending</Badge>;
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b">
        <div className="flex items-center gap-3">
          <Link to="/fulfillment/orders">
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                {fulfillment.fulfillmentNumber}
              </h1>
              <Badge className="text-xs">{fulfillment.status}</Badge>
              <Badge variant="outline" className="text-xs">
                {fulfillment.priority} Priority
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Sales Order:{' '}
              <Link
                to="/sales/orders/$orderId"
                params={{ orderId: fulfillment.salesOrderId }}
                className="font-mono text-primary hover:underline"
              >
                {fulfillment.salesOrderNumber}
              </Link>
              {fulfillment.customerName ? ` • Customer: ${fulfillment.customerName}` : ''}
              {' • '}Source: {fulfillment.sourceChannel || 'DIRECT'}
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
              {createPickingTaskMutation.isPending ? 'Creating Task...' : 'Create Picking Task'}
            </Button>
          )}

          {fulfillment.status === 'PICKING' && (
            <Button size="sm" asChild className="gap-1.5">
              <Link to="/fulfillment/picking">
                <ClipboardCheck className="w-4 h-4" />
                Go to Picking Queue
              </Link>
            </Button>
          )}

          {fulfillment.status === 'PICKED' && fulfillment.requireQualityInspection && (
            <Button size="sm" asChild className="gap-1.5">
              <Link to="/fulfillment/quality" search={{ fulfillmentId: fulfillment.id }}>
                <ShieldCheck className="w-4 h-4" />
                Inspect Quality
              </Link>
            </Button>
          )}

          {fulfillment.status === 'PICKED' && !fulfillment.requireQualityInspection && (
            <Button size="sm" variant="outline" asChild className="gap-1.5">
              <Link to="/fulfillment/quality" search={{ fulfillmentId: fulfillment.id }}>
                <ShieldCheck className="w-4 h-4" />
                Inspect Quality (Optional)
              </Link>
            </Button>
          )}

          {fulfillment.status === 'QUALITY_FAILED' && (
            <Button size="sm" variant="destructive" asChild className="gap-1.5">
              <Link to="/fulfillment/quality" search={{ fulfillmentId: fulfillment.id }}>
                <ShieldCheck className="w-4 h-4" />
                Review / Override Quality
              </Link>
            </Button>
          )}

          {canPack && (
            <Button size="sm" asChild className="gap-1.5">
              <Link to="/fulfillment/packing" search={{ fulfillmentId: fulfillment.id }}>
                <Box className="w-4 h-4" />
                Open Packing Station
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
              Create Shipment
            </Button>
          )}

          {fulfillment.shipmentsCount > 0 && (
            <Button size="sm" variant="outline" asChild className="gap-1.5">
              <Link to="/fulfillment/shipments">
                <Truck className="w-4 h-4" />
                View Shipments ({fulfillment.shipmentsCount})
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Meta Info Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">Warehouse</span>
            <div className="font-semibold text-sm flex items-center gap-1.5">
              <Warehouse className="w-4 h-4 text-primary" />
              {fulfillment.warehouseName}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">Branch</span>
            <div className="font-semibold text-sm">
              {fulfillment.branchName}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">Packages</span>
            <div className="font-semibold text-sm flex items-center gap-1.5">
              <Package className="w-4 h-4 text-indigo-600" />
              {fulfillment.packagesCount} Parcels Packed
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">Created Date</span>
            <div className="font-semibold text-sm flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              {new Date(fulfillment.createdAt).toLocaleDateString()}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Line Items Table */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" />
            Fulfillment Line Items
          </CardTitle>
          <CardDescription>
            Progress of reserved, picked, quality-accepted, packed, and issued quantities per item
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item / SKU</TableHead>
                  <TableHead>UOM</TableHead>
                  <TableHead className="text-right">Requested</TableHead>
                  <TableHead className="text-right">Reserved</TableHead>
                  <TableHead className="text-right">Picked</TableHead>
                  <TableHead className="text-right">Accepted</TableHead>
                  <TableHead className="text-right">Packed</TableHead>
                  <TableHead className="text-right">Issued</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fulfillment.lines?.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell className="font-mono text-xs font-medium">
                      {line.productName || `#${line.inventoryItemId}`}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {line.unitOfMeasureName}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {line.requestedQuantity}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {line.reservedQuantity}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {line.pickedQuantity}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {line.acceptedQuantity}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {line.packedQuantity}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {line.issuedQuantity}
                    </TableCell>
                    <TableCell className="text-right">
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
              Picking Tasks ({fulfillment.pickingTasksCount})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {fulfillment.pickingTasks.length === 0 ? (
              <p className="text-xs text-muted-foreground">No picking tasks created yet.</p>
            ) : (
              <div className="space-y-2">
                {fulfillment.pickingTasks.map((pt) => (
                  <div key={pt.id} className="flex items-center justify-between p-2 rounded border text-xs">
                    <span className="font-mono font-medium">{pt.taskNumber}</span>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">{pt.status}</Badge>
                      <Link to="/fulfillment/picking" className="text-primary hover:underline">
                        Open Queue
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
              Packages & Shipments ({fulfillment.packagesCount} pkg / {fulfillment.shipmentsCount} ship)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {fulfillment.packages.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Packages</div>
                {fulfillment.packages.map((pkg) => (
                  <div key={pkg.id} className="flex items-center justify-between p-2 rounded border text-xs">
                    <div>
                      <span className="font-mono font-medium">{pkg.packageNumber}</span>
                      <span className="ml-2 text-muted-foreground font-mono">{pkg.packageBarcode}</span>
                    </div>
                    <Badge variant={pkg.isLocked ? 'secondary' : 'outline'} className="text-[10px]">
                      {pkg.packageType}{pkg.isLocked ? ' • Locked' : ''}
                    </Badge>
                  </div>
                ))}
              </div>
            )}

            {fulfillment.shipments.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Shipments</div>
                {fulfillment.shipments.map((shp) => (
                  <div key={shp.id} className="flex items-center justify-between p-2 rounded border text-xs">
                    <div>
                      <span className="font-mono font-medium">{shp.shipmentNumber}</span>
                      {shp.pickupVerificationCode && (
                        <span className="ml-2 text-muted-foreground font-mono">
                          Code: {shp.pickupVerificationCode}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">{shp.status}</Badge>
                      <Link to="/fulfillment/dispatch" className="text-primary hover:underline">
                        Dispatch
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No shipments created yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {fulfillment.statusHistory.length > 0 && (
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              Status History
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {fulfillment.statusHistory.map((sh) => (
                <div key={sh.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 p-2 rounded border text-xs">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">{sh.previousStatus}</Badge>
                    <span>→</span>
                    <Badge className="text-[10px]">{sh.newStatus}</Badge>
                    <span className="font-medium">{sh.operationType}</span>
                    {sh.reason && <span className="text-muted-foreground">— {sh.reason}</span>}
                  </div>
                  <span className="text-muted-foreground font-mono">
                    {new Date(sh.createdAt).toLocaleString()}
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
