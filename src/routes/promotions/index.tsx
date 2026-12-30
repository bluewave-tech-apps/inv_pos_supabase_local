import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PromotionsListTable } from '@/modules/promotions/components/PromotionsListTable'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import {
  clonePromotionServerFn,
  listPromotionsServerFn,
  pausePromotionServerFn,
  resumePromotionServerFn,
} from '@/modules/promotions/api/promotions.api'
import type { PromotionDto } from '@/modules/promotions/types/promotions.types'

export const Route = createFileRoute('/promotions/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.catalogTitle'),
      description: i18n.t('promotions:meta.catalogDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionsListRoute,
})

function PromotionsListRoute() {
  const { t } = useTranslation('promotions')
  const [items, setItems] = useState<PromotionDto[]>([])
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState<{ search?: string; status?: string }>({})

  const load = async (f = filters) => {
    setLoading(true)
    try {
      const res = await listPromotionsServerFn({
        data: {
          companyId: '1',
          search: f.search,
          status: f.status as any,
        },
      })
      setItems(res.items as PromotionDto[])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <ScreenGuard screenKey="promotions.catalog.list">
      <div className="p-6 max-w-7xl mx-auto">
        <PromotionsListTable
          items={items}
          isLoading={loading}
          onPause={async (id) => {
            await pausePromotionServerFn({ data: { companyId: '1', promotionId: id } })
            await load()
          }}
          onResume={async (id) => {
            await resumePromotionServerFn({ data: { companyId: '1', promotionId: id } })
            await load()
          }}
          onClone={async (promo) => {
            await clonePromotionServerFn({
              data: {
                companyId: '1',
                sourcePromotionId: promo.id,
                newCode: `${promo.code}_COPY`,
                newName: `${promo.name} ${t('common.copySuffix')}`,
              },
            })
            await load()
          }}
          onFilterChange={(next) => {
            setFilters(next)
            load(next)
          }}
        />
      </div>
    </ScreenGuard>
  )
}

