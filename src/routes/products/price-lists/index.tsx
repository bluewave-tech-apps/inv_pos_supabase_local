/**
 * Price Lists Management Dashboard Route
 * Route: /products/price-lists/
 * Feature: 012-price-list-engine
 */

import React, { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Layers, Sliders, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PriceListDashboard } from '@/modules/pricing/components/PriceListDashboard'
import { ScreenGuard, PermissionGate } from '@/modules/rbac/components/PermissionGate'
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
  return (
    <ScreenGuard screenKey="products.price_lists">
      <PriceListsPageContent />
    </ScreenGuard>
  )
}

function PriceListsPageContent() {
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
    <div className="p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <PermissionGate permission="products.price_list.assignment.view">
          <Link to="/products/price-lists/assignments">
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
              <Layers className="h-3.5 w-3.5" />
              Scope Assignments
            </Button>
          </Link>
        </PermissionGate>
        <PermissionGate permission="products.pricing.preview">
          <Link to="/products/price-lists/preview">
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
              <Sliders className="h-3.5 w-3.5" />
              Pricing Simulator
            </Button>
          </Link>
        </PermissionGate>
        <PermissionGate permission="products.pricing.settings.view">
          <Link to="/products/price-lists/settings">
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
              <Settings className="h-3.5 w-3.5" />
              Pricing Settings
            </Button>
          </Link>
        </PermissionGate>
      </div>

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
