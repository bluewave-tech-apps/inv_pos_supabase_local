import React, { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Layers, Pencil, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { generateSeoMeta } from '@/lib/seo/meta'
import { PermissionGate, ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  getSalesChannelDetailServerFn,
  upsertSalesChannelOrderSettingsServerFn,
  upsertSalesChannelSettingsServerFn,
} from '@/modules/sales-channels/api/sales-channels-core.api'
import { SalesChannelOrderSettingsForm } from '@/modules/sales-channels/components/core/SalesChannelOrderSettingsForm'
import { SalesChannelSettingsForm } from '@/modules/sales-channels/components/core/SalesChannelSettingsForm'
import { SalesChannelStatusBadge } from '@/modules/sales-channels/components/core/SalesChannelStatusBadge'
import { ChannelFulfillmentLocationsPanel } from '@/modules/sales-channels/components/fulfillment/ChannelFulfillmentLocationsPanel'
import { ChannelInventoryWorkspace } from '@/modules/sales-channels/components/inventory/ChannelInventoryWorkspace'
import { ChannelListingsWorkspace } from '@/modules/sales-channels/components/listings/ChannelListingsWorkspace'
import { ChannelPaymentMethodsPanel } from '@/modules/sales-channels/components/payments/ChannelPaymentMethodsPanel'
import { ChannelPriceListsPanel } from '@/modules/sales-channels/components/pricing/ChannelPriceListsPanel'
import { ChannelOrdersTab } from '@/modules/sales-channels/components/core/ChannelOrdersTab'
import { IntegrationsListPanel } from '@/modules/sales-channels/components/integrations/IntegrationsListPanel'
import { ExternalMappingsQueue } from '@/modules/sales-channels/components/integrations/ExternalMappingsQueue'
import { SyncLogsRetryTable } from '@/modules/sales-channels/components/integrations/SyncLogsRetryTable'
import { ChannelAuditLogsTable } from '@/modules/sales-channels/components/audit/ChannelAuditLogsTable'
import { getSalesChannelAuditLogsServerFn } from '@/modules/sales-channels/api/sales-channels-reports.api'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'
import {
  useSalesChannelsStore,
  type SalesChannelDetailTab,
} from '@/modules/sales-channels/stores/sales-channels.store'

export const Route = createFileRoute('/sales-channels/$channelId/')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Sales Channel Command Hub',
      description:
        'Operational detail hub for channel settings, listings, pricing, inventory, fulfillment, payments, and integrations.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: SalesChannelDetailRoute,
})

const HUB_TABS: Array<{ key: SalesChannelDetailTab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'settings', label: 'General & Order Settings' },
  { key: 'listings', label: 'Products / Listings' },
  { key: 'pricing', label: 'Pricing' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'fulfillment', label: 'Fulfillment' },
  { key: 'payments', label: 'Payments' },
  { key: 'integrations', label: 'Integrations' },
  { key: 'orders', label: 'Orders' },
  { key: 'audit', label: 'Audit Logs' },
]

function SalesChannelDetailRoute() {
  const { channelId } = Route.useParams()
  const queryClient = useQueryClient()
  const { hasPermission } = useAuthorization()
  const { activeDetailTab, setActiveChannel, setActiveDetailTab } =
    useSalesChannelsStore()
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const [orderSettingsError, setOrderSettingsError] = useState<string | null>(null)

  useEffect(() => {
    setActiveChannel(channelId, 'overview')
  }, [channelId, setActiveChannel])

  const detailQuery = useQuery({
    queryKey: ['sales-channels', 'detail', channelId],
    queryFn: () => getSalesChannelDetailServerFn({ data: { channelId } }),
  })

  const saveSettingsMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) =>
      upsertSalesChannelSettingsServerFn({ data: values as never }),
    onSuccess: () => {
      setSettingsError(null)
      queryClient.invalidateQueries({
        queryKey: ['sales-channels', 'detail', channelId],
      })
    },
    onError: (err) => {
      setSettingsError(
        err instanceof Error ? err.message : 'Failed to save commercial settings'
      )
    },
  })

  const saveOrderSettingsMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) =>
      upsertSalesChannelOrderSettingsServerFn({ data: values as never }),
    onSuccess: () => {
      setOrderSettingsError(null)
      queryClient.invalidateQueries({
        queryKey: ['sales-channels', 'detail', channelId],
      })
    },
    onError: (err) => {
      setOrderSettingsError(
        err instanceof Error ? err.message : 'Failed to save order settings'
      )
    },
  })

  const canUpdateSettings = hasPermission('sales_channels.settings.update')
  const channel = detailQuery.data

  return (
    <ScreenGuard screenKey="sales_channels.detail">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <Link
              to="/sales-channels"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sales Channels
            </Link>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight">
                {channel ? `${channel.name} (${channel.code})` : 'Channel Command Hub'}
              </h1>
              {channel && <SalesChannelStatusBadge status={channel.status} />}
            </div>
          </div>

          {channel && (
            <div className="flex items-center gap-2">
              <PermissionGate permission="sales_channels.update">
                <Link to="/sales-channels/$channelId/edit" params={{ channelId }}>
                  <Button variant="outline" size="sm" className="gap-1.5">
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Identity
                  </Button>
                </Link>
              </PermissionGate>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-[#1e2638] pb-2">
          {HUB_TABS.map((tab) => (
            <Button
              key={tab.key}
              variant={activeDetailTab === tab.key ? 'default' : 'ghost'}
              size="sm"
              className="h-8 text-xs"
              onClick={() => setActiveDetailTab(tab.key)}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        {detailQuery.isLoading || !channel ? (
          <div className="text-sm text-muted-foreground">Loading channel details...</div>
        ) : (
          <>
            {activeDetailTab === 'overview' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Layers className="h-4 w-4 text-amber-500" />
                      Identity & Classification
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Code:</span>
                      <span className="font-mono font-semibold">{channel.code}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Type:</span>
                      <span>{channel.channelType.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Ownership:</span>
                      <Badge variant="outline">
                        {channel.isInternal ? 'Internal' : 'External'}
                      </Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Currency:</span>
                      <span className="font-mono">{channel.defaultCurrencyCode}</span>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-500" />
                      Channel Footprint
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="grid grid-cols-2 gap-2 text-xs">
                    <div>Published Listings: {channel.counts?.publishedListings ?? 0}</div>
                    <div>Total Listings: {channel.counts?.listings ?? 0}</div>
                    <div>Warehouses: {channel.counts?.fulfillmentLocations ?? 0}</div>
                    <div>Price Lists: {channel.counts?.priceLists ?? 0}</div>
                    <div>Payment Methods: {channel.counts?.paymentMethods ?? 0}</div>
                    <div>Integrations: {channel.counts?.integrations ?? 0}</div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Commercial Rules Snapshot</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1.5 text-xs">
                    <div>
                      Guest Checkout:{' '}
                      {channel.settings?.allowGuestCheckout ? 'Allowed' : 'Disabled'}
                    </div>
                    <div>
                      Reservation Policy:{' '}
                      {channel.orderSettings?.reservationPolicy ?? 'RESERVE_ON_CONFIRMATION'}
                    </div>
                    <div>
                      Shipment Trigger:{' '}
                      {channel.orderSettings?.shipmentTriggerStage ?? 'ON_ORDER_CONFIRMATION'}
                    </div>
                    <div>Negative Stock: Strictly Forbidden (false)</div>
                  </CardContent>
                </Card>
              </div>
            )}

            {activeDetailTab === 'settings' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SalesChannelSettingsForm
                  channelId={channel.id}
                  settings={channel.settings}
                  isSaving={saveSettingsMutation.isPending}
                  canUpdate={canUpdateSettings}
                  errorMessage={settingsError}
                  onSave={async (vals) => {
                    await saveSettingsMutation.mutateAsync(vals)
                  }}
                />

                <SalesChannelOrderSettingsForm
                  channelId={channel.id}
                  orderSettings={channel.orderSettings}
                  isSaving={saveOrderSettingsMutation.isPending}
                  canUpdate={canUpdateSettings}
                  errorMessage={orderSettingsError}
                  onSave={async (vals) => {
                    await saveOrderSettingsMutation.mutateAsync(vals)
                  }}
                />
              </div>
            )}

            {activeDetailTab === 'listings' && (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Link
                    to="/sales-channels/$channelId/listings"
                    params={{ channelId }}
                    className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    Open Dedicated Full-Screen Listings View →
                  </Link>
                </div>
                <ChannelListingsWorkspace channelId={channelId} />
              </div>
            )}

            {activeDetailTab === 'pricing' && (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Link
                    to="/sales-channels/$channelId/pricing"
                    params={{ channelId }}
                    className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    Open Dedicated Full-Screen Pricing View →
                  </Link>
                </div>
                <ChannelPriceListsPanel channelId={channelId} />
              </div>
            )}

            {activeDetailTab === 'inventory' && (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Link
                    to="/sales-channels/$channelId/inventory"
                    params={{ channelId }}
                    className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    Open Dedicated Full-Screen Inventory View →
                  </Link>
                </div>
                <ChannelInventoryWorkspace channelId={channelId} />
              </div>
            )}

            {activeDetailTab === 'fulfillment' && (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Link
                    to="/sales-channels/$channelId/fulfillment"
                    params={{ channelId }}
                    className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    Open Dedicated Full-Screen Fulfillment View →
                  </Link>
                </div>
                <ChannelFulfillmentLocationsPanel channelId={channelId} />
              </div>
            )}

            {activeDetailTab === 'payments' && (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Link
                    to="/sales-channels/$channelId/payments"
                    params={{ channelId }}
                    className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    Open Dedicated Full-Screen Payments View →
                  </Link>
                </div>
                <ChannelPaymentMethodsPanel channelId={channelId} />
              </div>
            )}

            {activeDetailTab === 'orders' && (
              <div className="space-y-3">
                <ChannelOrdersTab channelId={channelId} />
              </div>
            )}

            {activeDetailTab === 'integrations' && (
              <div className="space-y-6">
                <div className="flex justify-end">
                  <Link
                    to="/sales-channels/$channelId/integrations"
                    params={{ channelId }}
                    className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    Open Dedicated Full-Screen Integrations View →
                  </Link>
                </div>
                <IntegrationsListPanel channelId={channelId} />
                <ExternalMappingsQueue channelId={channelId} />
                <SyncLogsRetryTable channelId={channelId} />
              </div>
            )}

            {activeDetailTab === 'audit' && (
              <ChannelDetailAuditLogsTab channelId={channelId} />
            )}

            {!['overview', 'settings', 'listings', 'pricing', 'inventory', 'fulfillment', 'payments', 'orders', 'integrations', 'audit'].includes(
              activeDetailTab
            ) && (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  Dedicated {activeDetailTab} workspace view will load in its module route / tab.
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </ScreenGuard>
  )
}

function ChannelDetailAuditLogsTab({ channelId }: { channelId: string }) {
  const [page, setPage] = useState(1)
  const pageSize = 20
  const [filters, setFilters] = useState<{ action?: string; entityType?: string }>({})

  const auditQuery = useQuery({
    queryKey: ['sales-channels', channelId, 'audit-logs', { page, pageSize, ...filters }],
    queryFn: () =>
      getSalesChannelAuditLogsServerFn({
        data: {
          channelId,
          page,
          pageSize,
          action: filters.action,
          entityType: filters.entityType,
        },
      }),
  })

  return (
    <ChannelAuditLogsTable
      channelId={channelId}
      logs={auditQuery.data?.items ?? []}
      total={auditQuery.data?.total ?? 0}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      onFilterChange={(newFilters) => {
        setFilters(newFilters)
        setPage(1)
      }}
      isLoading={auditQuery.isLoading}
    />
  )
}

