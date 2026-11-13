import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { getSalesChannelDetailServerFn } from '@/modules/sales-channels/api/sales-channels-core.api'
import { ChannelPaymentMethodsPanel } from '@/modules/sales-channels/components/payments/ChannelPaymentMethodsPanel'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'

export const Route = createFileRoute('/sales-channels/$channelId/payments')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Channel Payment Methods',
      description:
        'Enable, order, and govern canonical tender types allowed on this sales channel checkout and order import.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: SalesChannelPaymentsRoute,
})

function SalesChannelPaymentsRoute() {
  const { channelId } = Route.useParams()
  const detailQuery = useQuery({
    queryKey: ['sales-channels', 'detail', channelId],
    queryFn: () => getSalesChannelDetailServerFn({ data: { channelId } }),
  })

  return (
    <ScreenGuard screenKey="sales_channels.payments">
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
              ? `${detailQuery.data.name} — Payment Methods`
              : 'Channel Payment Methods'}
          </h1>
        </div>

        <ChannelPaymentMethodsPanel channelId={channelId} />
      </div>
    </ScreenGuard>
  )
}

