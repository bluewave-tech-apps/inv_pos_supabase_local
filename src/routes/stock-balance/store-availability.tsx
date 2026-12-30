/**
 * Retail Store Dynamic Sellable Availability Route
 * Feature: 007-stock-balance-engine
 */

import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  Store,
  RefreshCw,
  Building2,
  Clock,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import i18n from '@/lib/i18n'
import { formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format'
import { generateSeoMeta } from '@/lib/seo/meta'
import { requirePermission } from '@/modules/rbac/utils/route-guards'
import { StockBalanceLayout } from '@/modules/stock-balance/components/layout/StockBalanceLayout'
import {
  getStoreAvailabilityServerFn,
  listStoresForAvailabilityServerFn,
} from '@/modules/stock-balance/api/store-availability.server'
import { StoreAvailabilityMatrix } from '@/modules/stock-balance/components/store-availability/StoreAvailabilityMatrix'
import { WarehouseRoutingBreakdown } from '@/modules/stock-balance/components/store-availability/WarehouseRoutingBreakdown'
import type { ItemStoreAvailability } from '@/modules/stock-balance/types/stock-balance.types'

export const Route = createFileRoute('/stock-balance/store-availability')({
  beforeLoad: async () => {
    await requirePermission('inventory.stock.view', '/stock-balance/store-availability')
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('stockBalance:seo.storeAvailabilityTitle', 'Store Sellable Availability | Inventory ERP'),
      description: i18n.t(
        'stockBalance:seo.storeAvailabilityDescription',
        'Dynamic sellable inventory matrix computed across authorized retail store warehouses.'
      ),
    }),
  }),
  component: StoreAvailabilityPage,
})

function StoreAvailabilityPage() {
  const { t, i18n: i18nInstance } = useTranslation()
  const [selectedStoreId, setSelectedStoreId] = useState<string>('')
  const [selectedItemForBreakdown, setSelectedItemForBreakdown] =
    useState<ItemStoreAvailability | null>(null)

  // 1. Fetch available stores
  const { data: stores = [], isLoading: isLoadingStores } = useQuery({
    queryKey: ['stores-for-availability'],
    queryFn: () => listStoresForAvailabilityServerFn(),
  })

  // Select first store by default when loaded
  useEffect(() => {
    if (!selectedStoreId && stores.length > 0) {
      setSelectedStoreId(stores[0].id)
    }
  }, [stores, selectedStoreId])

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
  })

  const currentStore = stores.find((s) => s.id === selectedStoreId)

  const actions = (
    <Button
      variant="outline"
      size="sm"
      onClick={() => refetch()}
      disabled={isLoadingAvailability}
    >
      <RefreshCw
        className={`w-4 h-4 me-1.5 ${isLoadingAvailability ? 'animate-spin' : ''}`}
      />
      {t('common.refresh', 'Refresh')}
    </Button>
  )

  return (
    <StockBalanceLayout
      title={t('stockBalance.storeAvailabilityTitle', 'Store Sellable Availability')}
      description={t(
        'stockBalance.storeAvailabilitySubtitle',
        'Dynamic sellable stock computed in real-time across authorized warehouse assignments.'
      )}
      actions={actions}
    >
      <div className="space-y-6">
        {/* Store Selection Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-muted/40 rounded-xl border">
          <div className="flex items-center gap-3">
            <Store className="w-5 h-5 text-primary" />
            <div>
              <label
                htmlFor="store-select"
                className="text-xs font-semibold text-muted-foreground block"
              >
                {t('stockBalance.storeAvailability.activeStoreLabel', 'Active Retail Store:')}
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
                <Building2 className="w-3.5 h-3.5 me-1 text-primary" />
                {t('stockBalance.storeAvailability.authorizedWarehousesBadge', {
                  count: formatLocaleNumber(
                    availabilityData.authorizedWarehousesCount,
                    i18nInstance.language
                  ),
                })}
              </Badge>
              <span className="text-muted-foreground">
                {t('stockBalance.storeAvailability.lastSynced', {
                  time: formatLocaleDateTime(availabilityData.queriedAt, i18nInstance.language),
                })}
              </span>
            </div>
          )}
        </div>

        {/* Availability Content */}
        {isLoadingAvailability ? (
          <div className="border rounded-xl p-12 flex flex-col items-center justify-center text-muted-foreground gap-3">
            <Clock className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm">
              {t(
                'stockBalance.storeAvailability.loadingMatrix',
                'Calculating real-time store availability matrix...'
              )}
            </p>
          </div>
        ) : availabilityData ? (
          <StoreAvailabilityMatrix
            items={availabilityData.items}
            storeName={currentStore?.name}
            onSelectWarehouseBreakdown={(item) => setSelectedItemForBreakdown(item)}
          />
        ) : (
          <div className="border rounded-xl p-12 text-center text-muted-foreground">
            <p>
              {t(
                'stockBalance.storeAvailability.selectStorePrompt',
                'Please select a store to view sellable stock.'
              )}
            </p>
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
    </StockBalanceLayout>
  )
}
