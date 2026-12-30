/**
 * Price Lists Management Dashboard Route
 * Route: /products/price-lists/
 * Feature: 012-price-list-engine
 */

import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Layers, Sliders, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { PriceListDashboard } from '@/modules/pricing/components/PriceListDashboard'
import { ScreenGuard, PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  getPricingBootstrapServerFn,
  listPriceListsServerFn,
  createPriceListServerFn,
  archivePriceListServerFn,
  activatePriceListServerFn,
  deactivatePriceListServerFn,
} from '@/modules/pricing/api/price-lists.api'
import type { PriceListType } from '@/modules/pricing/types/pricing.types'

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
  const { t } = useTranslation('pricing')
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const bootstrapQuery = useQuery({
    queryKey: ['pricing', 'bootstrap'],
    queryFn: () => getPricingBootstrapServerFn(),
  })

  const companyId = bootstrapQuery.data?.companyId ?? ''

  const priceListsQuery = useQuery({
    queryKey: ['pricing', 'price-lists', companyId],
    queryFn: () =>
      listPriceListsServerFn({
        data: { companyId, pageSize: 100 },
      }),
    enabled: Boolean(companyId),
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['pricing'] })
    queryClient.invalidateQueries({ queryKey: ['sales-channels'] })
  }

  const createMutation = useMutation({
    mutationFn: (data: {
      code: string
      name: string
      description?: string
      type: PriceListType
      currencyId: string
      allowManualOverride: boolean
    }) =>
      createPriceListServerFn({
        data: {
          companyId,
          ...data,
        },
      }),
    onSuccess: (created) => {
      invalidateAll()
      toast({
        title: t('routes.index.createdToastTitle'),
        description: t('routes.index.createdToastDesc', {
          name: created.name,
          code: created.code,
        }),
      })
    },
  })

  const activateMutation = useMutation({
    mutationFn: (id: string) => activatePriceListServerFn({ data: { id } }),
    onSuccess: (updated) => {
      invalidateAll()
      toast({
        title: t('routes.index.enabledToastTitle'),
        description: t('routes.index.enabledToastDesc', {
          name: updated.name,
          code: updated.code,
        }),
      })
    },
    onError: (err) => {
      toast({
        title: t('routes.index.enableErrorTitle'),
        description: err instanceof Error ? err.message : t('routes.index.operationFailed'),
        variant: 'destructive',
      })
    },
  })

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => deactivatePriceListServerFn({ data: { id } }),
    onSuccess: (updated) => {
      invalidateAll()
      toast({
        title: t('routes.index.disabledToastTitle'),
        description: t('routes.index.disabledToastDesc', {
          name: updated.name,
          code: updated.code,
        }),
      })
    },
    onError: (err) => {
      toast({
        title: t('routes.index.disableErrorTitle'),
        description: err instanceof Error ? err.message : t('routes.index.operationFailed'),
        variant: 'destructive',
      })
    },
  })

  const archiveMutation = useMutation({
    mutationFn: (id: string) => archivePriceListServerFn({ data: { id } }),
    onSuccess: (updated) => {
      invalidateAll()
      toast({
        title: t('routes.index.archivedToastTitle'),
        description: t('routes.index.archivedToastDesc', {
          name: updated.name,
          code: updated.code,
        }),
      })
    },
    onError: (err) => {
      toast({
        title: t('routes.index.archiveErrorTitle'),
        description: err instanceof Error ? err.message : t('routes.index.operationFailed'),
        variant: 'destructive',
      })
    },
  })

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <PermissionGate permission="products.price_list.assignment.view">
          <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
            <Link to="/products/price-lists/assignments">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              {t('routes.index.scopeAssignmentsBtn')}
            </Link>
          </Button>
        </PermissionGate>
        <PermissionGate permission="products.pricing.preview">
          <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
            <Link to="/products/price-lists/preview">
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              {t('routes.index.pricingSimulatorBtn')}
            </Link>
          </Button>
        </PermissionGate>
        <PermissionGate permission="products.pricing.settings.view">
          <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
            <Link to="/products/price-lists/settings">
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              {t('routes.index.pricingSettingsBtn')}
            </Link>
          </Button>
        </PermissionGate>
      </div>

      <PriceListDashboard
        priceLists={priceListsQuery.data?.items ?? []}
        currencies={bootstrapQuery.data?.currencies ?? []}
        baseCurrencyId={bootstrapQuery.data?.baseCurrencyId ?? '1'}
        isLoading={bootstrapQuery.isLoading || priceListsQuery.isLoading}
        companyId={companyId}
        onCreatePriceList={async (data) => {
          await createMutation.mutateAsync(data)
        }}
        onArchivePriceList={async (id) => {
          await archiveMutation.mutateAsync(id)
        }}
        onActivatePriceList={async (id) => {
          await activateMutation.mutateAsync(id)
        }}
        onDeactivatePriceList={async (id) => {
          await deactivateMutation.mutateAsync(id)
        }}
      />
    </div>
  )
}
