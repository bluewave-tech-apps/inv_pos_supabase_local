/**
 * Purchase Orders List Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/orders/index
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '@/lib/i18n/format';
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
  AlertCircle,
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

function PurchaseOrdersListPage() {
  const { t, i18n } = useTranslation('purchasing');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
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
        return (
          <Badge
            variant="outline"
            className="bg-[var(--status-slate-bg)] text-[var(--status-slate-text)] border-[var(--status-slate-border)]"
          >
            {t('status.DRAFT')}
          </Badge>
        );
      case 'PENDING_APPROVAL':
        return (
          <Badge
            variant="outline"
            className="bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] border-[var(--status-amber-border)]"
          >
            {t('status.PENDING_APPROVAL')}
          </Badge>
        );
      case 'APPROVED':
        return (
          <Badge
            variant="outline"
            className="bg-[var(--status-blue-bg)] text-[var(--status-blue-text)] border-[var(--status-blue-border)]"
          >
            {t('status.APPROVED')}
          </Badge>
        );
      case 'PARTIALLY_RECEIVED':
        return (
          <Badge
            variant="outline"
            className="bg-[var(--status-purple-bg)] text-[var(--status-purple-text)] border-[var(--status-purple-border)]"
          >
            {t('status.PARTIALLY_RECEIVED')}
          </Badge>
        );
      case 'FULLY_RECEIVED':
        return (
          <Badge
            variant="outline"
            className="bg-[var(--status-emerald-bg)] text-[var(--status-emerald-text)] border-[var(--status-emerald-border)]"
          >
            {t('status.FULLY_RECEIVED')}
          </Badge>
        );
      case 'REJECTED':
        return (
          <Badge
            variant="outline"
            className="bg-[var(--status-rose-bg)] text-[var(--status-rose-text)] border-[var(--status-rose-border)]"
          >
            {t('status.REJECTED')}
          </Badge>
        );
      case 'CLOSED':
        return (
          <Badge
            variant="outline"
            className="bg-[var(--status-slate-bg)] text-[var(--status-slate-text)] border-[var(--status-slate-border)]"
          >
            {t('status.CLOSED')}
          </Badge>
        );
      default:
        return <Badge variant="outline">{t(`status.${status}`, { defaultValue: status })}</Badge>;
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
            {t('orders.listTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('orders.listSubtitle')}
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
            <RefreshCw
              className={`w-4 h-4 ${isFetching ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            {t('common.refresh')}
          </Button>
          <Button asChild size="sm" className="flex items-center gap-1.5">
            <Link to="/purchasing/orders/create">
              <Plus className="w-4 h-4" aria-hidden="true" />
              {t('orders.createButton')}
            </Link>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 absolute start-3 top-2.5 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label={t('orders.searchPlaceholder')}
                placeholder={t('orders.searchPlaceholder')}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="ps-9"
              />
            </div>
            <div>
              <select
                aria-label={t('common.allStatuses', 'Purchase order status')}
                className="w-full h-9 border border-input rounded-md px-3 bg-background text-base sm:text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">{t('common.allStatuses')}</option>
                <option value="DRAFT">{t('status.DRAFT')}</option>
                <option value="PENDING_APPROVAL">{t('status.PENDING_APPROVAL')}</option>
                <option value="APPROVED">{t('status.APPROVED')}</option>
                <option value="PARTIALLY_RECEIVED">{t('status.PARTIALLY_RECEIVED')}</option>
                <option value="FULLY_RECEIVED">{t('status.FULLY_RECEIVED')}</option>
                <option value="REJECTED">{t('status.REJECTED')}</option>
                <option value="CLOSED">{t('status.CLOSED')}</option>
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
                <TableHead>{t('orders.colPoNumber')}</TableHead>
                <TableHead>{t('orders.colSupplier')}</TableHead>
                <TableHead>{t('orders.colWarehouseBranch')}</TableHead>
                <TableHead>{t('orders.colOrderDate')}</TableHead>
                <TableHead>{t('orders.colExpectedDelivery')}</TableHead>
                <TableHead className="text-end">{t('orders.colGrandTotal')}</TableHead>
                <TableHead className="text-center">{t('orders.colStatus')}</TableHead>
                <TableHead className="w-20 text-center">{t('orders.colAction')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isError ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-destructive">
                    <div className="inline-flex items-center gap-2" role="alert">
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {error instanceof Error
                          ? error.message
                          : t('common.loadFailed', 'Failed to load purchase orders')}
                      </span>
                      <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
                        {t('common.refresh', 'Retry')}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ) : isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    <RefreshCw className="w-6 h-6 animate-spin motion-reduce:animate-none mx-auto mb-2 text-primary" aria-hidden="true" />
                    {t('orders.loadingList')}
                  </TableCell>
                </TableRow>
              ) : !data || data.items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    {t('orders.emptyList')}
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
                        <span className="ms-1 text-xs text-muted-foreground font-mono">
                          {t('orders.revTag', { rev: po.revisionNumber })}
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
                    <TableCell className="text-end font-mono font-semibold text-foreground">
                      {formatLocaleNumber(po.grandTotal, i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                      {po.currencyCode || 'EGP'}
                    </TableCell>
                    <TableCell className="text-center">
                      {getStatusBadge(po.status)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                        <Link
                          to="/purchasing/orders/$orderId"
                          params={{ orderId: po.id }}
                          aria-label={`${t('common.viewDetails', 'View')} ${po.poNumber}`}
                        >
                          <Eye
                            className="w-4 h-4 text-muted-foreground hover:text-foreground"
                            aria-hidden="true"
                          />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {data && data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t">
            <div className="text-xs text-muted-foreground">
              {t('orders.showingRange', {
                from: (page - 1) * pageSize + 1,
                to: Math.min(page * pageSize, data.total),
                total: data.total,
              })}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={t('common:table.previousPage', 'Previous page')}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                <ChevronLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
              </Button>
              <span className="text-xs text-muted-foreground px-2 font-mono">
                {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={t('common:table.nextPage', 'Next page')}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                <ChevronRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

