/**
 * Retail Store Dynamic Sellable Availability Route
 * Feature: 007-stock-balance-engine (US2 / T021)
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Store,
  Layers,
  ArrowLeft,
  RefreshCw,
  Building2,
  Clock,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  getStoreAvailabilityServerFn,
  listStoresForAvailabilityServerFn,
} from '@/modules/inventory/api/store-availability.server';
import { StoreAvailabilityMatrix } from '@/modules/inventory/components/store-availability/StoreAvailabilityMatrix';
import { WarehouseRoutingBreakdown } from '@/modules/inventory/components/store-availability/WarehouseRoutingBreakdown';
import type { ItemStoreAvailability } from '@/modules/inventory/types/stock-balance.types';

export const Route = createFileRoute('/inventory/stock/store-availability')({
  component: StoreAvailabilityPage,
});

export function StoreAvailabilityPage() {
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [selectedItemForBreakdown, setSelectedItemForBreakdown] =
    useState<ItemStoreAvailability | null>(null);

  // 1. Fetch available stores
  const { data: stores = [], isLoading: isLoadingStores } = useQuery({
    queryKey: ['stores-for-availability'],
    queryFn: () => listStoresForAvailabilityServerFn(),
  });

  // Select first store by default when loaded
  React.useEffect(() => {
    if (!selectedStoreId && stores.length > 0) {
      setSelectedStoreId(stores[0].id);
    }
  }, [stores, selectedStoreId]);

  // 2. Fetch dynamic store sellable inventory
  const {
    data: availabilityData,
    isLoading: isLoadingAvailability,
    refetch,
  } = useQuery({
    queryKey: ['store-availability', selectedStoreId],
    queryFn: () =>
      getStoreAvailabilityServerFn({
        data: {
          storeId: selectedStoreId,
          includeWarehouseBreakdown: true,
        },
      }),
    enabled: Boolean(selectedStoreId),
  });

  const currentStore = stores.find((s) => s.id === selectedStoreId);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              to="/inventory"
              className="text-muted-foreground hover:text-foreground inline-flex items-center text-sm"
            >
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Inventory
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Store Sellable Availability</h1>
          <p className="text-sm text-muted-foreground">
            Dynamic sellable stock computed in real-time across authorized warehouse assignments.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoadingAvailability}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoadingAvailability ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Store Selection Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-muted/40 rounded-xl border">
        <div className="flex items-center gap-3">
          <Store className="w-5 h-5 text-primary" />
          <div>
            <label htmlFor="store-select" className="text-xs font-semibold text-muted-foreground block">
              Active Retail Store:
            </label>
            <select
              id="store-select"
              className="h-9 px-3 py-1 font-medium border rounded-md bg-background text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              value={selectedStoreId}
              onChange={(e) => setSelectedStoreId(e.target.value)}
              disabled={isLoadingStores}
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.storeCode}) — {s.branchName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {availabilityData && (
          <div className="flex items-center gap-4 text-xs">
            <Badge variant="outline" className="px-2.5 py-1">
              <Building2 className="w-3.5 h-3.5 mr-1 text-primary" />
              {availabilityData.authorizedWarehousesCount} Warehouses Authorized
            </Badge>
            <span className="text-muted-foreground">
              Last synced: {new Date(availabilityData.queriedAt).toLocaleTimeString()}
            </span>
          </div>
        )}
      </div>

      {/* Availability Content */}
      {isLoadingAvailability ? (
        <div className="border rounded-xl p-12 flex flex-col items-center justify-center text-muted-foreground gap-3">
          <Clock className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm">Calculating real-time store availability matrix...</p>
        </div>
      ) : availabilityData ? (
        <StoreAvailabilityMatrix
          items={availabilityData.items}
          storeName={currentStore?.name}
          onSelectWarehouseBreakdown={(item) => setSelectedItemForBreakdown(item)}
        />
      ) : (
        <div className="border rounded-xl p-12 text-center text-muted-foreground">
          <p>Please select a store to view sellable stock.</p>
        </div>
      )}

      {/* Warehouse Routing Breakdown Modal */}
      <WarehouseRoutingBreakdown
        item={selectedItemForBreakdown}
        isOpen={Boolean(selectedItemForBreakdown)}
        onClose={() => setSelectedItemForBreakdown(null)}
        storeName={currentStore?.name}
      />
    </div>
  );
}

export default StoreAvailabilityPage;

