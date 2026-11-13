import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { getSalesChannelDetailServerFn } from '@/modules/sales-channels/api/sales-channels-core.api'
import { IntegrationsListPanel } from '@/modules/sales-channels/components/integrations/IntegrationsListPanel'
import { ExternalMappingsQueue } from '@/modules/sales-channels/components/integrations/ExternalMappingsQueue'
import { SyncLogsRetryTable } from '@/modules/sales-channels/components/integrations/SyncLogsRetryTable'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'

export const Route = createFileRoute('/sales-channels/$channelId/integrations')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Channel Marketplace Integrations',
      description:
        'Manage external marketplace connectors, write-only encrypted secrets, external entity SKU mappings, and sync retry logs.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: SalesChannelIntegrationsRoute,
})

function SalesChannelIntegrationsRoute() {
  const { channelId } = Route.useParams()
  const detailQuery = useQuery({
    queryKey: ['sales-channels', 'detail', channelId],
    queryFn: () => getSalesChannelDetailServerFn({ data: { channelId } }),
  })

  return (
    <ScreenGuard screenKey="sales_channels.integrations">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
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
              ? `${detailQuery.data.name} — Marketplace Integrations`
              : 'Marketplace Integrations'}
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure connectors for Shopify, Amazon, Noon, Salla, Zid, or custom webhooks with encrypted credential vaulting.
          </p>
        </div>

        <IntegrationsListPanel channelId={channelId} />
        <ExternalMappingsQueue channelId={channelId} />
        <SyncLogsRetryTable channelId={channelId} />
      </div>
    </ScreenGuard>
  )
}

