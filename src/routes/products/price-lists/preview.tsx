/**
 * Pricing Engine Preview & Simulation Route
 * Feature: 012-price-list-engine (US7: T069)
 * @module routes/products/price-lists/preview
 */

import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  ChevronLeft,
  Sliders,
  GitCompare,
  Sparkles,
} from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PricingSimulatorForm } from '@/modules/pricing/components/PricingSimulatorForm'
import { PricingDiagnosticCard } from '@/modules/pricing/components/PricingDiagnosticCard'
import { PriceVersionDiffCard } from '@/modules/pricing/components/PriceVersionDiffCard'
import { previewPricingServerFn } from '@/modules/pricing/api/pricing-resolution.api'
import { listPriceListsServerFn } from '@/modules/pricing/api/price-lists.api'
import { listVersionsByPriceListServerFn } from '@/modules/pricing/api/price-versions.api'
import type { PricingResolutionContext } from '@/modules/pricing/types/pricing.types'
import type { PricingSimulationResult } from '@/modules/pricing/services/pricing-preview.service'

export const Route = createFileRoute('/products/price-lists/preview')({
  component: PricingPreviewPage,
})

function PricingPreviewPage() {
  return (
    <ScreenGuard screenKey="products.price_lists.preview">
      <PricingPreviewContent />
    </ScreenGuard>
  )
}

function PricingPreviewContent() {
  const { t } = useTranslation('pricing')
  const [companyId] = useState('1')
  const [simulation, setSimulation] = useState<PricingSimulationResult | null>(null)
  const [isSimulating, setIsSimulating] = useState(false)
  const [simulationError, setSimulationError] = useState<string | null>(null)

  const { data: allVersions = [] } = useQuery({
    queryKey: ['price-list-versions-for-diff', companyId],
    queryFn: async () => {
      const { items } = await listPriceListsServerFn({
        data: { companyId, pageSize: 100 },
      })
      const versionGroups = await Promise.all(
        items.map((pl) =>
          listVersionsByPriceListServerFn({ data: { priceListId: pl.id } })
        )
      )
      return versionGroups.flat().map((v) => ({
        id: v.id,
        versionNumber: v.versionNumber,
        status: v.status,
      }))
    },
  })

  const handleSimulate = async (context: PricingResolutionContext) => {
    setIsSimulating(true)
    setSimulationError(null)
    try {
      const res = (await previewPricingServerFn({
        data: context,
      })) as PricingSimulationResult
      setSimulation(res)
    } catch (err: unknown) {
      setSimulationError(
        err instanceof Error ? err.message : t('routes.preview.errFailed')
      )
    } finally {
      setIsSimulating(false)
    }
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6 max-w-6xl">
      {/* Navigation & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div>
          <Link
            to="/products/price-lists"
            className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mb-1"
          >
            <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {t('routes.preview.backToLists')}
          </Link>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <h1 className="text-xl font-bold tracking-tight">{t('routes.preview.title')}</h1>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('routes.preview.subtitle')}
          </p>
        </div>
      </div>

      <Tabs defaultValue="simulator" className="space-y-4">
        <TabsList className="grid w-full sm:w-[400px] grid-cols-2">
          <TabsTrigger value="simulator" className="text-xs gap-1.5">
            <Sliders className="h-3.5 w-3.5" /> {t('routes.preview.tabSimulator')}
          </TabsTrigger>
          <TabsTrigger value="diff" className="text-xs gap-1.5">
            <GitCompare className="h-3.5 w-3.5" /> {t('routes.preview.tabDiff')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="simulator" className="space-y-4">
          <PricingSimulatorForm onSimulate={handleSimulate} isLoading={isSimulating} />

          {simulationError && (
            <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-xs">
              {simulationError}
            </div>
          )}

          <PricingDiagnosticCard simulation={simulation} />
        </TabsContent>

        <TabsContent value="diff" className="space-y-4">
          <PriceVersionDiffCard
            key={allVersions.map((v) => v.id).join(',') || 'fallback'}
            availableVersions={
              allVersions.length > 0
                ? allVersions
                : [
                    { id: '1', versionNumber: 1, status: 'PUBLISHED' },
                    { id: '2', versionNumber: 2, status: 'DRAFT' },
                  ]
            }
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
