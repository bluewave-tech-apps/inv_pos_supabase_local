/**
 * Sales Order Detail & Split Warehouse Fulfillment Route
 * Feature: 010-transactions-management (US2: T027)
 */

import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  FileText,
  CheckCircle2,
  Truck,
  ArrowLeft,
  Warehouse,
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
  getSalesOrderByIdServerFn,
  confirmSalesOrderServerFn,
  fulfillSalesOrderServerFn,
} from '@/modules/sales/api/sales-orders.api';

export const Route = createFileRoute('/sales/orders/$orderId')({
  component: SalesOrderDetailPage,
});

function SalesOrderDetailPage() {
  const { orderId } = Route.useParams();

  const { data: order, isLoading, refetch } = useQuery({
    queryKey: ['sales-order-detail', orderId],
    queryFn: () => getSalesOrderByIdServerFn({ data: { salesOrderId: orderId } }),
  });

  const confirmMutation = useMutation({
    mutationFn: () =>
      confirmSalesOrderServerFn({
        data: { salesOrderId: orderId, reservationExpiryHours: 72 },
      }),
    onSuccess: () => refetch(),
  });

  const fulfillLineMutation = useMutation({
    mutationFn: (line: any) =>
      fulfillSalesOrderServerFn({
        data: {
          salesOrderId: orderId,
          generateInvoice: true,
          idempotencyKey: `FULFILL-${orderId}-${line.id}-${Date.now()}`,
          fulfillments: [
            {
              salesOrderLineId: line.id,
              warehouseId: line.warehouseId,
              fulfillQuantity: line.remainingQuantity,
            },
          ],
        },
      }),
    onSuccess: () => refetch(),
  });

  if (isLoading || !order) {
    return (
      <div className="p-6 text-center text-muted-foreground">
        Loading sales order details...
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/sales/orders">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <FileText className="w-6 h-6 text-primary" />
              Sales Order {order.orderNumber}
            </h1>
            <p className="text-xs text-muted-foreground">
              Customer: <strong>{order.customerName}</strong> • Branch: {order.branchName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-sm">
            {order.status}
          </Badge>
          {order.status === 'DRAFT' && (
            <Button
              size="sm"
              disabled={confirmMutation.isPending}
              onClick={() => confirmMutation.mutate()}
            >
              <CheckCircle2 className="w-4 h-4 mr-1.5" />
              Confirm & Reserve Stock
            </Button>
          )}
        </div>
      </div>

      {/* Multi-Warehouse Allocation Table */}
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-base flex items-center gap-2">
            <Warehouse className="w-4 h-4 text-primary" />
            Warehouse Allocation & Fulfillment Lines
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU / Item</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">Ordered</TableHead>
                <TableHead className="text-right">Reserved</TableHead>
                <TableHead className="text-right">Fulfilled</TableHead>
                <TableHead className="text-right">Line Total</TableHead>
                <TableHead className="text-right">Dispatch</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {order.lines.map((line: any) => (
                <TableRow key={line.id}>
                  <TableCell>
                    <div className="font-medium">{line.itemName}</div>
                    <div className="text-xs font-mono text-muted-foreground">
                      {line.itemSku}
                    </div>
                  </TableCell>
                  <TableCell>{line.warehouseName}</TableCell>
                  <TableCell className="text-right">{Number(line.orderedQuantity).toFixed(2)}</TableCell>
                  <TableCell className="text-right">{Number(line.reservedQuantity).toFixed(2)}</TableCell>
                  <TableCell className="text-right">{Number(line.fulfilledQuantity).toFixed(2)}</TableCell>
                  <TableCell className="text-right font-semibold">
                    ${Number(line.lineTotal).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right">
                    {(order.status === 'CONFIRMED' || order.status === 'PARTIALLY_FULFILLED') &&
                      Number(line.remainingQuantity) > 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={fulfillLineMutation.isPending}
                          onClick={() => fulfillLineMutation.mutate(line)}
                        >
                          <Truck className="w-3.5 h-3.5 mr-1" />
                          Dispatch ({Number(line.remainingQuantity).toFixed(0)})
                        </Button>
                      )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

