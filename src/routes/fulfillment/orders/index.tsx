/**
 * All Fulfillment Orders Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T078
 * @module routes/fulfillment/orders/index
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute, Link } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { useQuery } from '@tanstack/react-query';
import { formatLocaleDate } from '@/lib/i18n/format';
import { translateFulfillmentEnum } from '@/modules/fulfillment/utils/fulfillment-i18n';
import { listFulfillmentsFn } from '@/modules/fulfillment/api/fulfillment-allocation.server';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, Eye, Package, ArrowLeft } from 'lucide-react';

export const Route = createFileRoute('/fulfillment/orders/')({
  component: FulfillmentOrdersListPage,
  errorComponent: FulfillmentErrorBoundary,
});

function FulfillmentOrdersListPage() {
  const { t, i18n } = useTranslation('fulfillment');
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
          <h1 className="text-2xl font-bold tracking-tight">{t('pages.orders.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('pages.orders.subtitle')}
          </p>
        </div>
        <Link to="/fulfillment">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t('pages.orders.backToDashboard')}
          </Button>
        </Link>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base">{t('pages.orders.cardTitle')}</CardTitle>
              <CardDescription>{t('pages.orders.cardDesc')}</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-64">
                <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t('pages.orders.searchPlaceholder')}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="ps-8 h-9 text-xs"
                />
              </div>
              <select
                className="h-9 px-3 border rounded-md text-xs bg-background"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">{t('common.allStatuses')}</option>
                <option value="PENDING_ALLOCATION">{t('statuses.PENDING_ALLOCATION')}</option>
                <option value="ALLOCATED">{t('statuses.ALLOCATED')}</option>
                <option value="RESERVED">{t('statuses.RESERVED')}</option>
                <option value="PARTIALLY_FULFILLED">{t('statuses.PARTIALLY_FULFILLED')}</option>
                <option value="PICKING">{t('statuses.PICKING')}</option>
                <option value="PICKED">{t('statuses.PICKED')}</option>
                <option value="QUALITY_PASSED">{t('statuses.QUALITY_PASSED')}</option>
                <option value="QUALITY_FAILED">{t('statuses.QUALITY_FAILED')}</option>
                <option value="PACKING">{t('statuses.PACKING')}</option>
                <option value="PACKED">{t('statuses.PACKED')}</option>
                <option value="READY_FOR_PICKUP">{t('statuses.READY_FOR_PICKUP')}</option>
                <option value="READY_FOR_DISPATCH">{t('statuses.READY_FOR_DISPATCH')}</option>
                <option value="DISPATCHED">{t('statuses.DISPATCHED')}</option>
                <option value="COMPLETED">{t('statuses.COMPLETED')}</option>
                <option value="CANCELLED">{t('statuses.CANCELLED')}</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              {t('pages.orders.loading')}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
              {t('pages.orders.empty')}
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('pages.orders.columns.fulfillmentNo')}</TableHead>
                    <TableHead>{t('pages.orders.columns.salesOrderNo')}</TableHead>
                    <TableHead>{t('pages.orders.columns.warehouse')}</TableHead>
                    <TableHead>{t('pages.orders.columns.channel')}</TableHead>
                    <TableHead>{t('pages.orders.columns.priority')}</TableHead>
                    <TableHead>{t('pages.orders.columns.status')}</TableHead>
                    <TableHead>{t('pages.orders.columns.createdDate')}</TableHead>
                    <TableHead className="text-end">{t('pages.orders.columns.action')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((f) => (
                    <TableRow key={f.id} className="hover:bg-muted/50">
                      <TableCell className="font-mono font-medium text-xs" dir="ltr">
                        {f.fulfillmentNumber}
                      </TableCell>
                      <TableCell className="font-mono text-xs" dir="ltr">
                        <Link
                          to="/sales/orders/$orderId"
                          params={{ orderId: f.salesOrderId }}
                          className="text-primary hover:underline"
                        >
                          {f.salesOrderNumber || `#${f.salesOrderId}`}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs">
                        {f.warehouseName ||
                          t('common.warehouseFallback', { id: f.warehouseId })}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-[10px]">
                          {f.sourceChannel || t('common.direct')}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-[10px]">
                          {translateFulfillmentEnum(t, 'priorities', f.priority)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge className="text-[10px]">
                          {translateFulfillmentEnum(t, 'statuses', f.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatLocaleDate(f.createdAt, i18n.language)}
                      </TableCell>
                      <TableCell className="text-end">
                        <Link
                          to="/fulfillment/orders/$fulfillmentId"
                          params={{ fulfillmentId: f.id }}
                        >
                          <Button size="sm" variant="ghost" className="h-8 text-xs">
                            <Eye className="w-3.5 h-3.5 me-1" /> {t('pages.orders.viewDetails')}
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
