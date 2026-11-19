/**
 * Fulfillment Order Details Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T077
 * @module routes/fulfillment/orders/$fulfillmentId
 */

import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { getFulfillmentByIdFn } from '@/modules/fulfillment/api/fulfillment-allocation.server';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Package,
  Layers,
  Truck,
  CheckCircle2,
  Clock,
  ArrowLeft,
  Calendar,
  Warehouse,
  History,
} from 'lucide-react';

export const Route = createFileRoute('/fulfillment/orders/$fulfillmentId')({
  component: FulfillmentDetailsPage,
});

function FulfillmentDetailsPage() {
  const { fulfillmentId } = Route.useParams();
  const companyId = '1';

  const { data: fulfillment, isLoading } = useQuery({
    queryKey: ['fulfillment-detail', companyId, fulfillmentId],
    queryFn: () =>
      getFulfillmentByIdFn({
        data: {
          companyId,
          fulfillmentId,
        },
      }),
  });

  if (isLoading) {
    return <div className="p-8 text-center text-muted-foreground">Loading fulfillment details...</div>;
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
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                {fulfillment.fulfillmentNumber}
              </h1>
              <Badge className="text-xs">{fulfillment.status}</Badge>
              <Badge variant="outline" className="text-xs">
                {fulfillment.priority} Priority
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Sales Order Ref #{fulfillment.salesOrderId?.toString() || 'N/A'} • Source: {fulfillment.sourceChannel || 'DIRECT'}
            </p>
          </div>
        </div>
      </div>

      {/* Meta Info Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">Warehouse</span>
            <div className="font-semibold text-sm flex items-center gap-1.5">
              <Warehouse className="w-4 h-4 text-primary" />
              Warehouse #{fulfillment.warehouseId?.toString() || 'Default'}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">Branch</span>
            <div className="font-semibold text-sm">
              Branch #{fulfillment.branchId?.toString()}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="text-xs text-muted-foreground">Packages</span>
            <div className="font-semibold text-sm flex items-center gap-1.5">
              <Package className="w-4 h-4 text-indigo-600" />
              {fulfillment.packages?.length || 0} Parcels Packed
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
            Progress of allocated, picked, and packed quantities per item
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item Code</TableHead>
                  <TableHead className="text-right">Ordered</TableHead>
                  <TableHead className="text-right">Allocated</TableHead>
                  <TableHead className="text-right">Picked</TableHead>
                  <TableHead className="text-right">Packed</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fulfillment.lines?.map((line: any) => (
                  <TableRow key={line.id}>
                    <TableCell className="font-mono text-xs">
                      #{line.inventoryItemId?.toString()}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {line.requestedQuantity?.toString()}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {line.allocatedQuantity?.toString()}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {line.pickedQuantity?.toString()}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {line.packedQuantity?.toString()}
                    </TableCell>
                    <TableCell className="text-right">
                      {Number(line.pickedQuantity) >= Number(line.requestedQuantity) ? (
                        <Badge className="bg-emerald-600 text-white text-[10px]">Fully Picked</Badge>
                      ) : Number(line.pickedQuantity) > 0 ? (
                        <Badge className="bg-amber-600 text-white text-[10px]">Partially Picked</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">Pending</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
