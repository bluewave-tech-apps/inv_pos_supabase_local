import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { getSalesChannelDetailServerFn } from '@/modules/sales-channels/api/sales-channels-core.api'
import { SalesChannelStatusBadge } from '@/modules/sales-channels/components/core/SalesChannelStatusBadge'
import { ChannelPriceListsPanel } from '@/modules/sales-channels/components/pricing/ChannelPriceListsPanel'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'

export const Route = createFileRoute('/sales-channels/$channelId/pricing')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Channel Price Lists',
      description:
        'Manage priority-ordered price list assignments, default pricing windows, and currency alignment per channel.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: SalesChannelPricingRoute,
})

function SalesChannelPricingRoute() {
  const { channelId } = Route.useParams()
  const detailQuery = useQuery({
    queryKey: ['sales-channels', 'detail', channelId],
    queryFn: () => getSalesChannelDetailServerFn({ data: { channelId } }),
  })

  return (
    <ScreenGuard screenKey="sales_channels.pricing">
      <div className="p-6 max-w-7xl mx-auto space-y-5">
        <div className="space-y-1">
          <Link
            to="/sales-channels/$channelId"
            params={{ channelId }}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {detailQuery.data?.name ?? 'Channel Command Hub'}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">
              {detailQuery.data
                ? `${detailQuery.data.name} — Price List Assignments`
                : 'Channel Price List Assignments'}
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

