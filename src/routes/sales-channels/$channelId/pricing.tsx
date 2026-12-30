import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { getSalesChannelDetailServerFn } from '@/modules/sales-channels/api/sales-channels-core.api'
import { SalesChannelStatusBadge } from '@/modules/sales-channels/components/core/SalesChannelStatusBadge'
import { ChannelPriceListsPanel } from '@/modules/sales-channels/components/pricing/ChannelPriceListsPanel'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'
import { getLocalizedChannelName } from '@/modules/sales-channels/utils/sales-channels-i18n'

export const Route = createFileRoute('/sales-channels/$channelId/pricing')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales-channels:seo.pricingTitle'),
      description: i18n.t('sales-channels:seo.pricingDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: SalesChannelPricingRoute,
})

function SalesChannelPricingRoute() {
  const { t, i18n: activeI18n } = useTranslation('sales-channels')
  const { channelId } = Route.useParams()
  const detailQuery = useQuery({
    queryKey: ['sales-channels', 'detail', channelId],
    queryFn: () => getSalesChannelDetailServerFn({ data: { channelId } }),
  })
  const channelName = detailQuery.data
    ? getLocalizedChannelName(detailQuery.data, activeI18n.language)
    : undefined

  return (
    <ScreenGuard screenKey="sales_channels.pricing">
      <div className="p-6 max-w-7xl mx-auto space-y-5">
        <div className="space-y-1">
          <Link
            to="/sales-channels/$channelId"
            params={{ channelId }}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            {t('routes.subpage.backTo', { name: channelName ?? t('screens.detail') })}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">
              {channelName
                ? t('routes.pricing.titleWithChannel', { name: channelName })
                : t('routes.pricing.titleFallback')}
            </h1>
            {detailQuery.data && (
              <>
                <SalesChannelStatusBadge status={detailQuery.data.status} />
                {detailQuery.data.defaultCurrencyCode && (
                  <Badge variant="outline" className="font-mono text-xs">
                    {detailQuery.data.defaultCurrencyCode}
                  </Badge>
                )}
              </>
            )}
          </div>
        </div>

        <ChannelPriceListsPanel channelId={channelId} />
      </div>
    </ScreenGuard>
  )
}

