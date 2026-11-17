/**
 * Purchase Receipts List Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/receipts/index
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Truck,
  Eye,
  RefreshCw,
  Building,
  Warehouse,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Clock,
  RotateCcw,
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
import { listPurchaseReceiptsServerFn } from '@/modules/purchasing/api/purchase-receiving.api';
import type { PurchaseReceiptStatus } from '@/modules/purchasing/types/purchasing.types';

export const Route = createFileRoute('/purchasing/receipts/')({
  component: PurchaseReceiptsListPage,
});

function PurchaseReceiptsListPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['purchase-receipts', { search, statusFilter, page }],
    queryFn: () =>
      listPurchaseReceiptsServerFn({
        data: {
          search: search || undefined,
          status: (statusFilter as PurchaseReceiptStatus) || undefined,
          page,
          pageSize,
        },
      }),
  });

  const getStatusBadge = (status: PurchaseReceiptStatus) => {
    switch (status) {
      case 'DRAFT':
        return (
          <Badge variant="outline" className="bg-slate-500/10 text-slate-600 border-slate-300 gap-1">
            <Clock className="h-3 w-3" /> Draft
          </Badge>
        );
      case 'PENDING_APPROVAL':
        return (
          <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-300 gap-1">
            <Clock className="h-3 w-3" /> QA Pending
          </Badge>
        );
      case 'APPROVED':
        return (
          <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-300 gap-1">
            <ShieldCheck className="h-3 w-3" /> Approved
          </Badge>
        );
      case 'POSTED':
        return (
          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-300 gap-1">
            <CheckCircle2 className="h-3 w-3" /> Posted
          </Badge>
        );
      case 'REVERSED':
        return (
          <Badge variant="outline" className="bg-purple-500/10 text-purple-600 border-purple-300 gap-1">
            <RotateCcw className="h-3 w-3" /> Reversed
          </Badge>
        );
      case 'REJECTED':
      case 'CANCELLED':
        return (
          <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30 gap-1">
            <ShieldAlert className="h-3 w-3" /> {status}
          </Badge>
        );
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const receipts = data?.items || [];
  const totalCount = data?.total || 0;
  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-7xl">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Truck className="h-6 w-6 text-primary" />
            Goods Receipts (GRN)
          </h1>
          <p className="text-sm text-muted-foreground">
            Track warehouse dock deliveries, quality inspections, and inventory ledger postings
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-9 w-9"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
          <Link to="/purchasing/receipts/create">
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              Receive Inbound Goods
            </Button>
          </Link>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="shadow-sm">
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by GRN number, PO #, delivery note, or supplier..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9 h-9"
              />
            </div>

            <div className="w-full sm:w-56">
              <select
                className="w-full h-9 px-3 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="PENDING_APPROVAL">QA Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="POSTED">Posted</option>
                <option value="REVERSED">Reversed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Receipts Table */}
      <Card className="shadow-sm">
        <CardHeader className="pb-2">
          <div className="flex justify-between items-center">
            <CardTitle className="text-base font-semibold">
              Receipt Records ({totalCount})
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-36">Receipt #</TableHead>
                  <TableHead className="w-32">PO #</TableHead>
                  <TableHead className="min-w-[180px]">Supplier</TableHead>
                  <TableHead className="w-40">Warehouse</TableHead>
                  <TableHead className="w-32">Received Date</TableHead>
                  <TableHead className="w-28 text-center">Status</TableHead>
                  <TableHead className="w-24 text-center">Inspection</TableHead>
                  <TableHead className="w-20 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                      Loading goods receipts...
                    </TableCell>
                  </TableRow>
                ) : receipts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Truck className="h-8 w-8 text-muted-foreground/60" />
                        <p>No Goods Receipts found.</p>
                        <Link to="/purchasing/receipts/create">
                          <Button variant="outline" size="sm" className="mt-1 gap-1">
                            <Plus className="h-3.5 w-3.5" /> Receive Goods Now
                          </Button>
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  receipts.map((rcpt) => (
                    <TableRow key={rcpt.id} className="hover:bg-muted/30 transition-colors">
                      <TableCell className="font-mono font-medium text-primary">
                        <Link
                          to="/purchasing/receipts/$receiptId"
                          params={{ receiptId: rcpt.id }}
                          className="hover:underline"
                        >
                          {rcpt.receiptNumber}
                        </Link>
                      </TableCell>
                      <TableCell className="font-mono text-sm text-muted-foreground">
                        <Link
                          to="/purchasing/orders/$orderId"
                          params={{ orderId: rcpt.purchaseOrderId }}
                          className="hover:underline"
                        >
                          {rcpt.poNumber || '-'}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-foreground">{rcpt.supplierName}</div>
                        {rcpt.deliveryNoteNumber && (
                          <div className="text-xs text-muted-foreground">
                            Waybill: {rcpt.deliveryNoteNumber}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Warehouse className="h-3 w-3 shrink-0" />
                          <span className="truncate">{rcpt.warehouseName}</span>
                          {rcpt.isVirtualTransitWarehouse && (
                            <Badge variant="destructive" className="text-[10px] py-0 px-1 shrink-0">
                              Transit
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {new Date(rcpt.receivedDate).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-center">
                        {getStatusBadge(rcpt.status as PurchaseReceiptStatus)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={
                            rcpt.inspectionStatus === 'PASSED'
                              ? 'bg-emerald-500/10 text-emerald-600 border-emerald-300'
                              : rcpt.inspectionStatus === 'FAILED'
                              ? 'bg-destructive/10 text-destructive border-destructive/30'
                              : 'bg-muted text-muted-foreground'
                          }
                        >
                          {rcpt.inspectionStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          to="/purchasing/receipts/$receiptId"
                          params={{ receiptId: rcpt.id }}
                        >
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <Eye className="h-4 w-4" />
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
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4">
              <span className="text-xs text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  disabled={page <= 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                  disabled={page >= totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
