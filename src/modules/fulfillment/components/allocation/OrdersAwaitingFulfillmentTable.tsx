/**
 * Orders Awaiting Fulfillment Table
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/allocation/OrdersAwaitingFulfillmentTable
 */

import React, { useState } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Search, PackagePlus, Eye, ArrowRight, Warehouse, AlertCircle } from 'lucide-react';

export interface AwaitingOrderLine {
  id: string;
  inventoryItemId: string;
  inventoryCode: string;
  unitOfMeasureId?: string;
  orderedQuantity: number;
  fulfilledQuantity: number;
  allocatedQuantity?: number;
  remainingToAllocate?: number;
  warehouseId: string;
  warehouseName: string;
}

export interface AwaitingOrder {
  id: string;
  orderNumber: string;
  orderDate: string;
  customerName: string;
  customerPhone?: string | null;
  grandTotal: number;
  linesCount: number;
  fulfillmentsCount: number;
  lines: AwaitingOrderLine[];
}

interface OrdersAwaitingFulfillmentTableProps {
  orders: AwaitingOrder[];
  isLoading?: boolean;
  initialSearch?: string;
  onSelectOrderForFulfillment: (order: AwaitingOrder) => void;
  onViewOrderDetails?: (orderId: string) => void;
}

export const OrdersAwaitingFulfillmentTable: React.FC<OrdersAwaitingFulfillmentTableProps> = ({
  orders,
  isLoading = false,
  initialSearch = '',
  onSelectOrderForFulfillment,
  onViewOrderDetails,
}) => {
  const [searchTerm, setSearchTerm] = useState(initialSearch);

  const filteredOrders = orders.filter(
    (order) =>
      order.orderNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.customerName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <PackagePlus className="h-5 w-5 text-primary" />
              Orders Awaiting Fulfillment
            </CardTitle>
            <CardDescription>
              Confirmed sales orders requiring warehouse stock allocation and preparation
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search orders or customer..."
                className="pl-8"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center items-center py-12 text-muted-foreground">
            Loading confirmed sales orders...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
            <AlertCircle className="h-10 w-10 mb-2 text-muted-foreground/50" />
            <p className="font-medium">No orders awaiting fulfillment</p>
            <p className="text-sm">All confirmed sales orders have active fulfillments.</p>
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order #</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Order Date</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead>Total Value</TableHead>
                  <TableHead>Warehouse Candidate</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOrders.map((order) => {
                  const suggestedWarehouse = order.lines[0]?.warehouseName || 'Unassigned';

                  return (
                    <TableRow key={order.id} className="hover:bg-muted/50">
                      <TableCell className="font-semibold text-primary">
                        {order.orderNumber}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{order.customerName}</div>
                        {order.customerPhone && (
                          <div className="text-xs text-muted-foreground">
                            {order.customerPhone}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {new Date(order.orderDate).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {order.linesCount} {order.linesCount === 1 ? 'item' : 'items'}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">
                        ${order.grandTotal.toFixed(2)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-sm">
                          <Warehouse className="h-4 w-4 text-muted-foreground" />
                          <span>{suggestedWarehouse}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          {onViewOrderDetails && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => onViewOrderDetails(order.id)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            size="sm"
                            className="gap-1.5"
                            onClick={() => onSelectOrderForFulfillment(order)}
                          >
                            Allocate
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
