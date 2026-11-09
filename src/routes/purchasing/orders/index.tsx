/**
 * Purchase Orders List Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/orders/index
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Filter,
  RefreshCw,
  ShoppingBag,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { listPurchaseOrdersServerFn } from '@/modules/purchasing/api/purchase-orders.api';
import type { PurchaseOrderStatus } from '@/modules/purchasing/types/purchasing.types';

export const Route = createFileRoute('/purchasing/orders/')({
  component: PurchaseOrdersListPage,
});

export function PurchaseOrdersListPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['purchase-orders', { search, statusFilter, page }],
    queryFn: () =>
      listPurchaseOrdersServerFn({
        data: {
          search: search || undefined,
          status: (statusFilter as PurchaseOrderStatus) || undefined,
          page,
          pageSize,
        },
      }),
  });

  const getStatusBadge = (status: PurchaseOrderStatus) => {
    switch (status) {
      case 'DRAFT':
        return <Badge variant="outline" className="bg-muted text-muted-foreground">Draft</Badge>;
      case 'PENDING_APPROVAL':
        return <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-200">Pending Approval</Badge>;
      case 'APPROVED':
        return <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-200">Approved</Badge>;
      case 'PARTIALLY_RECEIVED':
        return <Badge variant="outline" className="bg-purple-500/10 text-purple-600 border-purple-200">Partially Received</Badge>;
      case 'FULLY_RECEIVED':
        return <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-200">Fully Received</Badge>;
      case 'REJECTED':
        return <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">Rejected</Badge>;
      case 'CLOSED':
        return <Badge variant="outline" className="bg-gray-500/10 text-gray-600 border-gray-200">Closed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const totalPages = data ? Math.ceil(data.total / pageSize) : 1;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-primary" />
            Purchase Orders
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage multi-line commercial commitments, approval workflows, and supplier fulfillments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Link to="/purchasing/orders/create">
            <Button size="sm" className="flex items-center gap-1.5">
              <Plus className="w-4 h-4" />
              Create Purchase Order
            </Button>
          </Link>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Search PO#, Supplier, Ref#..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>
            <div>
              <select
                className="w-full h-9 border rounded-md px-3 bg-background text-sm text-foreground"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="PENDING_APPROVAL">Pending Approval</option>
                <option value="APPROVED">Approved</option>
                <option value="PARTIALLY_RECEIVED">Partially Received</option>
                <option value="FULLY_RECEIVED">Fully Received</option>
                <option value="REJECTED">Rejected</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>PO Number</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Warehouse / Branch</TableHead>
                <TableHead>Order Date</TableHead>
                <TableHead>Expected Delivery</TableHead>
                <TableHead className="text-right">Grand Total</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="w-20 text-center">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                    Loading purchase orders...
                  </TableCell>
                </TableRow>
              ) : !data || data.items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    No purchase orders found matching your criteria.
                  </TableCell>
                </TableRow>
              ) : (
                data.items.map((po) => (
                  <TableRow key={po.id} className="hover:bg-muted/30">
                    <TableCell className="font-mono font-medium text-foreground">
                      <Link
                        to="/purchasing/orders/$orderId"
                        params={{ orderId: po.id }}
                        className="hover:underline text-primary"
                      >
                        {po.poNumber}
                      </Link>
                      {po.revisionNumber > 1 && (
                        <span className="ml-1 text-xs text-muted-foreground font-mono">
                          (Rev {po.revisionNumber})
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-foreground">{po.supplierName}</div>
                      <div className="text-xs text-muted-foreground font-mono">{po.supplierCode}</div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm text-foreground">{po.warehouseName}</div>
                      <div className="text-xs text-muted-foreground">{po.branchName}</div>
                    </TableCell>
                    <TableCell className="text-sm font-mono text-muted-foreground">
                      {po.orderDate}
                    </TableCell>
                    <TableCell className="text-sm font-mono text-muted-foreground">
                      {po.expectedDeliveryDate || '-'}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-foreground">
                      {Number(po.grandTotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                      {po.currencyCode || 'EGP'}
                    </TableCell>
                    <TableCell className="text-center">
                      {getStatusBadge(po.status)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Link to="/purchasing/orders/$orderId" params={{ orderId: po.id }}>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <Eye className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {data && data.total > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t">
            <div className="text-xs text-muted-foreground">
              Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, data.total)} of{' '}
              {data.total} orders
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-xs text-muted-foreground px-2 font-mono">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

