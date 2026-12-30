import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { getSalesChannelDetailServerFn } from '@/modules/sales-channels/api/sales-channels-core.api'
import { ChannelFulfillmentLocationsPanel } from '@/modules/sales-channels/components/fulfillment/ChannelFulfillmentLocationsPanel'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'
import { getLocalizedChannelName } from '@/modules/sales-channels/utils/sales-channels-i18n'

export const Route = createFileRoute('/sales-channels/$channelId/fulfillment')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales-channels:seo.fulfillmentTitle'),
      description: i18n.t('sales-channels:seo.fulfillmentDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: SalesChannelFulfillmentRoute,
})

function SalesChannelFulfillmentRoute() {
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
    <ScreenGuard screenKey="sales_channels.fulfillment">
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
          <h1 className="text-2xl font-bold tracking-tight">
            {channelName
              ? t('routes.fulfillment.titleWithChannel', { name: channelName })
              : t('screens.fulfillment')}
          </h1>
        </div>

        <ChannelFulfillmentLocationsPanel channelId={channelId} />
      </div>
    </ScreenGuard>
  )
}

