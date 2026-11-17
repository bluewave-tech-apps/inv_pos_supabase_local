/**
 * Warehouse Fulfillment Queue Route (/sales/fulfillment)
 * Feature: 016-sales-management (T039)
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Package, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { listFulfillmentsServerFn } from '@/modules/sales/api/sales-fulfillment.api';
import { FulfillmentDashboard } from '@/modules/sales/components/fulfillment/FulfillmentDashboard';

export const Route = createFileRoute('/sales/fulfillment/')({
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
            Warehouse Fulfillment & Goods Issue
          </h1>
          <p className="text-sm text-muted-foreground">
            Execute staged picking, packing verification, and atomic Goods Issue dispatch.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-9 rounded-md border bg-background px-3 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="PICKING">PICKING</option>
            <option value="PACKED">PACKED</option>
            <option value="DISPATCHED">DISPATCHED</option>
          </select>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      <FulfillmentDashboard fulfillments={data?.items || []} isLoading={isLoading} />
    </div>
  );
}
