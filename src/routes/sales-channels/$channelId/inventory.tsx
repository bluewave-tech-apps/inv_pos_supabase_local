import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { getSalesChannelDetailServerFn } from '@/modules/sales-channels/api/sales-channels-core.api'
import { ChannelInventoryWorkspace } from '@/modules/sales-channels/components/inventory/ChannelInventoryWorkspace'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'

export const Route = createFileRoute('/sales-channels/$channelId/inventory')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Channel Inventory Policy & Allocations',
      description:
        'Configure SHARED, ALLOCATED, or PRIORITY_BASED inventory pooling, safety buffers, soft caps, and real-time availability preview.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: SalesChannelInventoryRoute,
})

function SalesChannelInventoryRoute() {
  const { channelId } = Route.useParams()
  const detailQuery = useQuery({
    queryKey: ['sales-channels', 'detail', channelId],
    queryFn: () => getSalesChannelDetailServerFn({ data: { channelId } }),
  })

  return (
    <ScreenGuard screenKey="sales_channels.inventory">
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
          <h1 className="text-2xl font-bold tracking-tight">
            {detailQuery.data
              ? `${detailQuery.data.name} — Inventory Pooling & Allocations`
              : 'Channel Inventory Pooling & Allocations'}
          </h1>
        </div>

        <ChannelInventoryWorkspace channelId={channelId} />
      </div>
    </ScreenGuard>
  )
}

