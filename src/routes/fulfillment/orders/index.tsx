/**
 * All Fulfillment Orders Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T078
 * @module routes/fulfillment/orders/index
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { listFulfillmentsFn } from '@/modules/fulfillment/api/fulfillment-allocation.server';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, Eye, Package, ArrowLeft } from 'lucide-react';

export const Route = createFileRoute('/fulfillment/orders/')({
  component: FulfillmentOrdersListPage,
});

function FulfillmentOrdersListPage() {
  const companyId = '1';
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const { data: fulfillments = [], isLoading } = useQuery({
    queryKey: ['all-fulfillments', companyId],
    queryFn: () => listFulfillmentsFn({ data: { companyId } }),
  });

  const filtered = fulfillments.filter((f) => {
    const matchesSearch =
      f.fulfillmentNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (f.salesOrderNumber?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
      (f.salesOrderId?.toString() || '').includes(searchTerm);
    const matchesStatus = statusFilter === 'ALL' || f.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fulfillment Orders Repository</h1>
          <p className="text-sm text-muted-foreground">
            Complete master list of customer orders undergoing preparation and dispatch
          </p>
        </div>
        <Link to="/fulfillment">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </Button>
        </Link>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base">Fulfillment Orders</CardTitle>
              <CardDescription>Filtered list of all commercial warehouse fulfillment records</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search order or fulfillment #..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 h-9 text-xs"
                />
              </div>
              <select
                className="h-9 px-3 border rounded-md text-xs bg-background"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING_ALLOCATION">Pending Allocation</option>
                <option value="ALLOCATED">Allocated</option>
                <option value="RESERVED">Reserved</option>
                <option value="PARTIALLY_FULFILLED">Partially Fulfilled</option>
                <option value="PICKING">Picking</option>
                <option value="PICKED">Picked</option>
                <option value="QUALITY_PASSED">Quality Passed</option>
                <option value="QUALITY_FAILED">Quality Failed</option>
                <option value="PACKING">Packing</option>
                <option value="PACKED">Packed</option>
                <option value="READY_FOR_PICKUP">Ready for Pickup</option>
                <option value="READY_FOR_DISPATCH">Ready for Dispatch</option>
                <option value="DISPATCHED">Dispatched</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="p-8 text-center text-xs text-muted-foreground">Loading orders...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
              No fulfillment orders found matching criteria.
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fulfillment #</TableHead>
                    <TableHead>Sales Order #</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created Date</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((f) => (
                    <TableRow key={f.id} className="hover:bg-muted/50">
                      <TableCell className="font-mono font-medium text-xs">
                        {f.fulfillmentNumber}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        <Link
                          to="/sales/orders/$orderId"
                          params={{ orderId: f.salesOrderId }}
                          className="text-primary hover:underline"
                        >
                          {f.salesOrderNumber || `#${f.salesOrderId}`}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs">
                        {f.warehouseName || `Warehouse #${f.warehouseId}`}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-[10px]">
                          {f.sourceChannel || 'DIRECT'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-[10px]">
                          {f.priority}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge className="text-[10px]">{f.status}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(f.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          to="/fulfillment/orders/$fulfillmentId"
                          params={{ fulfillmentId: f.id }}
                        >
                          <Button size="sm" variant="ghost" className="h-8 text-xs">
                            <Eye className="w-3.5 h-3.5 mr-1" /> View Details
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
