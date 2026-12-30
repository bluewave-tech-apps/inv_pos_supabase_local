/**
 * Shared TanStack Query hook to resolve live stock availability for multi-line modals
 * (Create Stock Reservation & Inter-Warehouse Transfer Dispatch)
 */

import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { getStockAvailabilityServerFn } from '../api/stock-balances.server'

export interface StockAvailabilityLookupRequest {
  inventoryItemId: string
  warehouseId: string
  locationId?: string
  mode: 'RESERVATION' | 'DISPATCH'
}

export interface LineStockAvailabilityState {
  key: string
  isLoading: boolean
  isError: boolean
  onHand: number
  reserved: number
  available: number
  binnedAvailable: number
  uomCode: string
  isTransitWarehouse: boolean
  nonAvailableBreakdown: string[]
}

export function buildAvailabilityKey(
  inventoryItemId: string,
  warehouseId: string,
  locationId?: string,
  mode: 'RESERVATION' | 'DISPATCH' = 'RESERVATION',
): string {
  return `${mode}::${inventoryItemId}::${warehouseId}::${locationId || 'NONE'}`
}

export function useLineStockAvailability(
  requests: StockAvailabilityLookupRequest[],
  enabled = true,
): Map<string, LineStockAvailabilityState> {
  const uniqueRequests = useMemo(() => {
    const map = new Map<string, StockAvailabilityLookupRequest>()
    for (const req of requests) {
      if (!req.inventoryItemId || !req.warehouseId) continue
      const key = buildAvailabilityKey(
        req.inventoryItemId,
        req.warehouseId,
        req.locationId,
        req.mode,
      )
      if (!map.has(key)) {
        map.set(key, req)
      }
    }
    return Array.from(map.entries())
  }, [requests])

  const queryResults = useQueries({
    queries: uniqueRequests.map(([key, req]) => ({
      queryKey: ['stock-availability', key],
      queryFn: () =>
        getStockAvailabilityServerFn({
          data: {
            inventoryItemId: req.inventoryItemId,
            warehouseId: req.warehouseId,
            locationId: req.locationId || undefined,
            mode: req.mode,
          },
        }),
      enabled: enabled && Boolean(req.inventoryItemId && req.warehouseId),
      staleTime: 15_000,
    })),
  })

  return useMemo(() => {
    const result = new Map<string, LineStockAvailabilityState>()
    uniqueRequests.forEach(([key], idx) => {
      const q = queryResults[idx]
      const data = q?.data
      result.set(key, {
        key,
        isLoading: Boolean(q?.isLoading || q?.isFetching),
        isError: Boolean(q?.isError),
        onHand: data ? parseFloat(data.quantityOnHand) || 0 : 0,
        reserved: data ? parseFloat(data.quantityReserved) || 0 : 0,
        available: data ? parseFloat(data.quantityAvailable) || 0 : 0,
        binnedAvailable: data ? parseFloat(data.binnedAvailable) || 0 : 0,
        uomCode: data?.uomCode ?? '',
        isTransitWarehouse: Boolean(data?.isTransitWarehouse),
        nonAvailableBreakdown: data?.nonAvailableBreakdown ?? [],
      })
    })
    return result
  }, [uniqueRequests, queryResults])
}
