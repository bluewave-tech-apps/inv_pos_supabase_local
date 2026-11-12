/**
 * Price Lists Management Dashboard Route
 * Route: /products/price-lists/
 * Feature: 012-price-list-engine
 */

import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { PriceListDashboard } from '@/modules/pricing/components/PriceListDashboard'
import {
  listPriceListsServerFn,
  createPriceListServerFn,
  archivePriceListServerFn,
  activatePriceListServerFn,
} from '@/modules/pricing/api/price-lists.api'
import type { PriceListDTO, PriceListType } from '@/modules/pricing/types/pricing.types'

export const Route = createFileRoute('/products/price-lists/')({
  component: PriceListsRouteComponent,
})

function PriceListsRouteComponent() {
  const [companyId] = useState('1') // Active company
  const [priceLists, setPriceLists] = useState<PriceListDTO[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const loadPriceLists = async () => {
    setIsLoading(true)
    try {
      const res = await listPriceListsServerFn({
        data: { companyId },
      })
      setPriceLists(res.items)
    } catch (err) {
      console.error('Failed to load price lists:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadPriceLists()
  }, [])

  const handleCreate = async (data: {
    code: string
    name: string
    description?: string
    type: PriceListType
    currencyId: string
    allowManualOverride: boolean
  }) => {
    await createPriceListServerFn({
      data: {
        companyId,
        ...data,
      },
    })
    await loadPriceLists()
  }

  const handleArchive = async (id: string) => {
    await archivePriceListServerFn({ data: { id } })
    await loadPriceLists()
  }

  const handleActivate = async (id: string) => {
    await activatePriceListServerFn({ data: { id } })
    await loadPriceLists()
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <PriceListDashboard
        priceLists={priceLists}
        isLoading={isLoading}
        companyId={companyId}
        onCreatePriceList={handleCreate}
        onArchivePriceList={handleArchive}
        onActivatePriceList={handleActivate}
      />
    </div>
  )
}
