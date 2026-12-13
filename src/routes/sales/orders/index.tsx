/**
 * Sales Orders List Route (/sales/orders)
 * Feature: 016-sales-management (T027)
 */

import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ShoppingBag, Search, RefreshCw, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { PermissionGate, AccessDeniedNotice } from '@/modules/rbac/components/PermissionGate';
import { listSalesOrdersServerFn } from '@/modules/sales/api/sales-orders.api';
import { useSalesOrdersStore } from '@/modules/sales/stores/sales-orders.store';
import { SalesOrdersTable } from '@/modules/sales/components/orders/SalesOrdersTable';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';

export const Route = createFileRoute('/sales/orders/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales:seo.ordersTitle'),
      description: i18n.t('sales:seo.ordersDesc'),
    }),
  }),
  component: SalesOrdersListRoute,
});

function SalesOrdersListRoute() {
  return (
    <PermissionGate
      anyOf={['sales.orders.view', 'sales.order.view']}
      fallback={<AccessDeniedNotice screenKey="sales.orders.list" />}
    >
      <SalesOrdersListPage />
    </PermissionGate>
  );
}

function SalesOrdersListPage() {
  const { t } = useTranslation('sales');
  const { filters, setFilters } = useSalesOrdersStore();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['sales-orders', filters],
    queryFn: () =>
      listSalesOrdersServerFn({
        data: {
          search: filters.search || undefined,
          status: filters.status || undefined,
          page: filters.page,
          pageSize: filters.pageSize,
        },
      }),
  });

  const orders = data?.items || [];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-primary" />
            {t('orders.list.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('orders.list.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4 me-2" />
            {t('common.refresh')}
          </Button>
          <Button size="sm" asChild>
            <Link to="/sales/orders/create">
              <Plus className="w-4 h-4 me-2" />
              {t('orders.list.newSalesOrder')}
            </Link>
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t('orders.list.searchPlaceholder')}
              value={filters.search}
              onChange={(e) => setFilters({ search: e.target.value })}
              className="ps-9"
            />
          </div>
          <select
            value={filters.status}
            onChange={(e) => setFilters({ status: e.target.value })}
            className="h-9 rounded-md border bg-background px-3 text-xs"
          >
            <option value="">{t('common.allStatuses')}</option>
            <option value="DRAFT">{translateSalesEnum(t, 'orderStatus', 'DRAFT')}</option>
            <option value="PENDING_APPROVAL">
              {translateSalesEnum(t, 'orderStatus', 'PENDING_APPROVAL')}
            </option>
            <option value="CONFIRMED">{translateSalesEnum(t, 'orderStatus', 'CONFIRMED')}</option>
            <option value="PROCESSING">
              {translateSalesEnum(t, 'orderStatus', 'PROCESSING')}
            </option>
            <option value="PARTIALLY_FULFILLED">
              {translateSalesEnum(t, 'orderStatus', 'PARTIALLY_FULFILLED')}
            </option>
            <option value="FULFILLED">{translateSalesEnum(t, 'orderStatus', 'FULFILLED')}</option>
            <option value="COMPLETED">{translateSalesEnum(t, 'orderStatus', 'COMPLETED')}</option>
            <option value="CANCELLED">{translateSalesEnum(t, 'orderStatus', 'CANCELLED')}</option>
          </select>
        </CardContent>
      </Card>

      <SalesOrdersTable orders={orders} isLoading={isLoading} />
    </div>
  );
}
