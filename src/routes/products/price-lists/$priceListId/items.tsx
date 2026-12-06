/**
 * Price List Items & Quantity Tiers Route
 * Route: /products/price-lists/$priceListId/items
 * Feature: 012-price-list-engine
 */

import React, { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Layers, BadgePercent } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PriceItemsTable } from '@/modules/pricing/components/PriceItemsTable'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { getPriceListByIdServerFn } from '@/modules/pricing/api/price-lists.api'
import {
  listVersionsByPriceListServerFn,
  getVersionByIdServerFn,
} from '@/modules/pricing/api/price-versions.api'
import {
  listPriceItemsServerFn,
  createPriceItemServerFn,
  updatePriceItemServerFn,
  deletePriceItemServerFn,
  setQuantityTiersServerFn,
} from '@/modules/pricing/api/price-items.api'
import type {
  PriceListDTO,
  PriceListVersionDTO,
  PriceListItemDTO,
} from '@/modules/pricing/types/pricing.types'
import type { QuantityTierInput } from '@/modules/pricing/schemas/price-item.schema'

export const Route = createFileRoute('/products/price-lists/$priceListId/items')({
  component: PriceListItemsRouteComponent,
})

function PriceListItemsRouteComponent() {
  return (
    <ScreenGuard screenKey="products.price_lists.items">
      <PriceListItemsContent />
    </ScreenGuard>
  )
}

function PriceListItemsContent() {
  const { t } = useTranslation('pricing')
  const { priceListId } = Route.useParams()
  const [priceList, setPriceList] = useState<PriceListDTO | null>(null)
  const [versions, setVersions] = useState<PriceListVersionDTO[]>([])
  const [selectedVersion, setSelectedVersion] = useState<PriceListVersionDTO | null>(null)
  const [items, setItems] = useState<PriceListItemDTO[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const loadData = async () => {
    setIsLoading(true)
    try {
      const [pl, vList] = await Promise.all([
        getPriceListByIdServerFn({ data: { id: priceListId } }),
        listVersionsByPriceListServerFn({ data: { priceListId } }),
      ])
      setPriceList(pl)
      setVersions(vList)

      // Select active published or latest version
      const active = vList.find((v) => v.status === 'PUBLISHED') || vList[0]
      if (active) {
        setSelectedVersion(active)
        const itemsRes = await listPriceItemsServerFn({
          data: { versionId: active.id },
        })
        setItems(itemsRes.items)
      }
    } catch (err) {
      console.error('Failed to load price items data:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [priceListId])

  const handleSelectVersion = async (versionId: string) => {
    const v = versions.find((item) => item.id === versionId)
    if (!v) return
    setSelectedVersion(v)
    setIsLoading(true)
    try {
      const itemsRes = await listPriceItemsServerFn({
        data: { versionId: v.id },
      })
      setItems(itemsRes.items)
    } finally {
      setIsLoading(false)
    }
  }

  const handleAddItem = async (data: {
    productId: string
    productVariantId?: string | null
    unitOfMeasureId: string
    unitPrice: string
  }) => {
    if (!selectedVersion) return
    await createPriceItemServerFn({
      data: {
        versionId: selectedVersion.id,
        productId: data.productId,
        productVariantId: data.productVariantId,
        unitOfMeasureId: data.unitOfMeasureId,
        unitPrice: data.unitPrice,
      },
    })
    const itemsRes = await listPriceItemsServerFn({
      data: { versionId: selectedVersion.id },
    })
    setItems(itemsRes.items)
  }

  const handleUpdateItem = async (id: string, data: { unitPrice: string }) => {
    if (!selectedVersion) return
    await updatePriceItemServerFn({
      data: {
        id,
        data: { unitPrice: data.unitPrice },
      },
    })
    const itemsRes = await listPriceItemsServerFn({
      data: { versionId: selectedVersion.id },
    })
    setItems(itemsRes.items)
  }

  const handleDeleteItem = async (id: string) => {
    if (!selectedVersion) return
    await deletePriceItemServerFn({
      data: { id },
    })
    const itemsRes = await listPriceItemsServerFn({
      data: { versionId: selectedVersion.id },
    })
    setItems(itemsRes.items)
  }

  const handleSaveTiers = async (itemId: string, tiers: QuantityTierInput[]) => {
    if (!selectedVersion) return
    await setQuantityTiersServerFn({
      data: {
        priceListItemId: itemId,
        tiers,
      },
    })
    const itemsRes = await listPriceItemsServerFn({
      data: { versionId: selectedVersion.id },
    })
    setItems(itemsRes.items)
  }

  if (isLoading && !priceList) {
    return (
      <div className="p-8 text-center text-muted-foreground text-xs">
        {t('routes.items.loading')}
      </div>
    )
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Link
          to="/products/price-lists/$priceListId"
          params={{ priceListId }}
        >
          <Button variant="ghost" size="sm" className="gap-1.5 text-xs">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t('routes.items.backToDetails')}
          </Button>
        </Link>
      </div>

      {/* Header and Version Selector */}
      <Card>
        <CardHeader className="p-6 pb-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-xl font-bold flex items-center gap-2">
                <BadgePercent className="h-5 w-5 text-primary" />
                {t('routes.items.titleSuffix', { name: priceList?.name })}
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('routes.items.subtitle', { count: items.length })}
              </p>
            </div>

            {/* Version dropdown */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Layers className="h-3.5 w-3.5" /> {t('routes.items.versionLabel')}
              </span>
              <div className="w-56">
                <Select
                  value={selectedVersion?.id ?? ''}
                  onValueChange={handleSelectVersion}
                >
                  <SelectTrigger aria-label={t('routes.items.selectVersionAria')} className="h-9 text-xs font-medium">
                    <SelectValue placeholder={t('routes.items.selectVersionPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    {versions.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {t('routes.items.versionOption', {
                          number: v.versionNumber,
                          status: t(`versionStatus.${v.status}`, { defaultValue: v.status }),
                        })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Items Table */}
      {selectedVersion && (
        <PriceItemsTable
          version={selectedVersion}
          items={items}
          isLoading={isLoading}
          onAddItem={handleAddItem}
          onUpdateItem={handleUpdateItem}
          onDeleteItem={handleDeleteItem}
          onSaveTiers={handleSaveTiers}
        />
      )}
    </div>
  )
}
