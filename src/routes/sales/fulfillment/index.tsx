/**
 * Warehouse Fulfillment Queue Route (/sales/fulfillment)
 * Feature: 016-sales-management (T039)
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Package, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { listFulfillmentsServerFn } from '@/modules/sales/api/sales-fulfillment.api';
import { FulfillmentDashboard } from '@/modules/sales/components/fulfillment/FulfillmentDashboard';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';

export const Route = createFileRoute('/sales/fulfillment/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales:seo.fulfillmentTitle'),
      description: i18n.t('sales:seo.fulfillmentDesc'),
    }),
  }),
  component: SalesFulfillmentListRoute,
});

function SalesFulfillmentListRoute() {
  return (
    <ScreenGuard screenKey="sales.fulfillment.dashboard">
      <SalesFulfillmentListPage />
    </ScreenGuard>
  );
}

function SalesFulfillmentListPage() {
  const { t } = useTranslation('sales');
  const [status, setStatus] = useState('');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['sales-fulfillments', status],
    queryFn: () => listFulfillmentsServerFn({ data: { status: status || undefined } }),
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Package className="w-6 h-6 text-primary" />
            {t('fulfillment.list.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('fulfillment.list.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-9 rounded-md border bg-background px-3 text-xs"
          >
            <option value="">{t('common.allStatuses')}</option>
            <option value="PENDING">{translateSalesEnum(t, 'fulfillmentStatus', 'PENDING')}</option>
            <option value="PICKING">{translateSalesEnum(t, 'fulfillmentStatus', 'PICKING')}</option>
            <option value="PACKED">{translateSalesEnum(t, 'fulfillmentStatus', 'PACKED')}</option>
            <option value="DISPATCHED">{translateSalesEnum(t, 'fulfillmentStatus', 'DISPATCHED')}</option>
          </select>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4 me-2" />
            {t('common.refresh')}
          </Button>
        </div>
      </div>

      <FulfillmentDashboard fulfillments={data?.items || []} isLoading={isLoading} />
    </div>
  );
}
