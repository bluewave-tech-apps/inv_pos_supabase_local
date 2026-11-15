/**
 * Multi-Warehouse Fulfillment Dashboard Component
 * Feature: 016-sales-management (T038)
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import { Eye, Package, Truck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface FulfillmentDashboardProps {
  fulfillments: Array<{
    id: string;
    fulfillmentNumber: string;
    orderNumber: string;
    customerName: string;
    warehouseName: string;
    status: string;
    createdAt: string;
    lines: Array<{ requestedQuantity: string; dispatchedQuantity: string }>;
  }>;
  isLoading?: boolean;
}

export function FulfillmentDashboard({ fulfillments, isLoading }: FulfillmentDashboardProps) {
  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fulfillment #</TableHead>
            <TableHead>Sales Order</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Warehouse</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Lines</TableHead>
            <TableHead>Created</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                Loading warehouse fulfillment tasks...
              </TableCell>
            </TableRow>
          ) : fulfillments.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                <Package className="w-6 h-6 mx-auto mb-2 opacity-40" />
                No fulfillment tasks queued.
              </TableCell>
            </TableRow>
          ) : (
            fulfillments.map((f) => (
              <TableRow key={f.id}>
                <TableCell className="font-mono font-medium">
                  <Link
                    to="/sales/fulfillment/$fulfillmentId"
                    params={{ fulfillmentId: f.id }}
                    className="text-primary hover:underline"
                  >
                    {f.fulfillmentNumber}
                  </Link>
                </TableCell>
                <TableCell className="font-mono">{f.orderNumber}</TableCell>
                <TableCell>{f.customerName}</TableCell>
                <TableCell>{f.warehouseName}</TableCell>
                <TableCell>
                  <Badge variant={f.status === 'DISPATCHED' ? 'default' : 'outline'}>
                    {f.status === 'DISPATCHED' && <Truck className="w-3 h-3 mr-1" />}
                    {f.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-mono">{f.lines.length}</TableCell>
                <TableCell>{new Date(f.createdAt).toLocaleDateString()}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/sales/fulfillment/$fulfillmentId" params={{ fulfillmentId: f.id }}>
                      <Eye className="w-4 h-4 mr-1" />
                      Process
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
