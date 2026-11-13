import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BarChart3, FileText, Plus, ShieldCheck, Tag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { PermissionGate, ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  activateSalesChannelServerFn,
  createSalesChannelTypeServerFn,
  deactivateSalesChannelServerFn,
  decideSalesChannelApprovalServerFn,
  deleteSalesChannelServerFn,
  listSalesChannelApprovalsServerFn,
  listSalesChannelLookupsServerFn,
  listSalesChannelsServerFn,
} from '@/modules/sales-channels/api/sales-channels-core.api'
import { getSalesChannelDashboardKPIsServerFn } from '@/modules/sales-channels/api/sales-channels-reports.api'
import { ChannelDashboardKPIs } from '@/modules/sales-channels/components/reports/ChannelDashboardKPIs'
import { ChannelPendingApprovalsDrawer } from '@/modules/sales-channels/components/core/ChannelPendingApprovalsDrawer'
import { ChannelTypeManagerModal } from '@/modules/sales-channels/components/core/ChannelTypeManagerModal'
import { SalesChannelsTable } from '@/modules/sales-channels/components/core/SalesChannelsTable'
import { SalesChannelStatusModal } from '@/modules/sales-channels/components/core/SalesChannelStatusModal'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'
import { useSalesChannelsStore } from '@/modules/sales-channels/stores/sales-channels.store'
import type { SalesChannelDto } from '@/modules/sales-channels/types/sales-channels.types'

export const Route = createFileRoute('/sales-channels/')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Sales Channels Directory',
      description:
        'Enterprise omnichannel governance directory, channel types, dual-control lifecycle approvals, and commercial policy overview.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: SalesChannelsIndexRoute,
})

function SalesChannelsIndexRoute() {
  const { t } = useTranslation('sales-channels')
  const queryClient = useQueryClient()
  const {
    searchQuery,
    statusFilter,
    channelTypeFilter,
    isInternalFilter,
    page,
    pageSize,
    isChannelTypeModalOpen,
    isPendingApprovalsDrawerOpen,
    setChannelTypeModalOpen,
    setPendingApprovalsDrawerOpen,
  } = useSalesChannelsStore()

  const [lifecycleModal, setLifecycleModal] = useState<{
    channel: SalesChannelDto | null
    action: 'activate' | 'deactivate' | 'suspend' | 'delete' | null
  }>({ channel: null, action: null })
  const [lifecycleError, setLifecycleError] = useState<string | null>(null)
  const [approvalBanner, setApprovalBanner] = useState<string | null>(null)
  const [typeError, setTypeError] = useState<string | null>(null)
  const [approvalError, setApprovalError] = useState<string | null>(null)

  const lookupsQuery = useQuery({
    queryKey: ['sales-channels', 'lookups'],
    queryFn: () => listSalesChannelLookupsServerFn(),
  })

  const channelsQuery = useQuery({
    queryKey: [
      'sales-channels',
      'list',
      { searchQuery, statusFilter, channelTypeFilter, isInternalFilter, page, pageSize },
    ],
    queryFn: () =>
      listSalesChannelsServerFn({
        data: {
          search: searchQuery || undefined,
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          channelTypeCode:
            channelTypeFilter === 'ALL' ? undefined : channelTypeFilter,
          isInternal:
            isInternalFilter === 'ALL'
              ? undefined
              : isInternalFilter === 'INTERNAL',
          page,
          pageSize,
        },
      }),
  })

  const approvalsQuery = useQuery({
    queryKey: ['sales-channels', 'approvals', 'PENDING'],
    queryFn: () =>
      listSalesChannelApprovalsServerFn({
        data: { status: 'PENDING', page: 1, pageSize: 50 },
      }),
  })

  const kpisQuery = useQuery({
    queryKey: ['sales-channels', 'reports', 'kpis'],
    queryFn: () => getSalesChannelDashboardKPIsServerFn({ data: {} }),
  })

  const lifecycleMutation = useMutation({
    mutationFn: async (reason: string) => {
      if (!lifecycleModal.channel || !lifecycleModal.action) return null
      if (lifecycleModal.action === 'activate') {
        return activateSalesChannelServerFn({
          data: { channelId: lifecycleModal.channel.id, reason },
        })
      }
      if (lifecycleModal.action === 'delete') {
        return deleteSalesChannelServerFn({
          data: { channelId: lifecycleModal.channel.id, reason },
        })
      }
      return deactivateSalesChannelServerFn({
        data: {
          channelId: lifecycleModal.channel.id,
          reason,
          targetStatus:
            lifecycleModal.action === 'suspend' ? 'SUSPENDED' : 'INACTIVE',
        },
      })
    },
    onSuccess: (res) => {
      setLifecycleError(null)
      setLifecycleModal({ channel: null, action: null })
      if (
        res &&
        'status' in res &&
        res.status === 'PENDING_APPROVAL'
      ) {
        setApprovalBanner(
          'Transition held under ApprovalPolicy and queued for secondary dual-control approval.'
        )
      }
      queryClient.invalidateQueries({ queryKey: ['sales-channels'] })
    },
    onError: (err) => {
      setLifecycleError(err instanceof Error ? err.message : 'Action failed')
    },
  })

  const createTypeMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) =>
      createSalesChannelTypeServerFn({ data: payload as never }),
    onSuccess: () => {
      setTypeError(null)
      queryClient.invalidateQueries({ queryKey: ['sales-channels', 'lookups'] })
    },
    onError: (err) => {
      setTypeError(err instanceof Error ? err.message : 'Failed to create channel type')
    },
  })

  const decideApprovalMutation = useMutation({
    mutationFn: async (input: {
      approvalRequestId: string
      decision: 'APPROVED' | 'REJECTED'
      notes?: string
    }) =>
      decideSalesChannelApprovalServerFn({
        data: {
          approvalRequestId: input.approvalRequestId,
          decision: input.decision,
          decisionNotes: input.notes ?? null,
        },
      }),
    onSuccess: () => {
      setApprovalError(null)
      queryClient.invalidateQueries({ queryKey: ['sales-channels'] })
    },
    onError: (err) => {
      setApprovalError(err instanceof Error ? err.message : 'Approval decision failed')
    },
  })

  const pendingApprovalsCount = approvalsQuery.data?.total ?? 0

  return (
    <ScreenGuard screenKey="sales_channels.dashboard">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {t('module.title', { defaultValue: 'Sales Channels Management' })}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('module.subtitle', {
                defaultValue:
                  'Govern omnichannel storefronts, catalog listings, pricing, fulfillment locations, inventory policies, payments, and integrations.',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setChannelTypeModalOpen(true)}
            >
              <Tag className="h-4 w-4" />
              Channel Types
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setPendingApprovalsDrawerOpen(true)}
            >
              <ShieldCheck className="h-4 w-4 text-amber-500" />
              Pending Approvals ({pendingApprovalsCount})
            </Button>

            <Link to="/sales-channels/reports">
              <Button variant="outline" size="sm" className="gap-1.5">
                <BarChart3 className="h-4 w-4 text-primary" />
                Reports
              </Button>
            </Link>

            <Link to="/sales-channels/audit-logs">
              <Button variant="outline" size="sm" className="gap-1.5">
                <FileText className="h-4 w-4 text-primary" />
                Audit Logs
              </Button>
            </Link>

            <PermissionGate permission="sales_channels.create">
              <Link to="/sales-channels/create">
                <Button size="sm" className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  New Sales Channel
                </Button>
              </Link>
            </PermissionGate>
          </div>
        </div>

        {/* Executive KPI overview for Screen 1 */}
        <ChannelDashboardKPIs kpis={kpisQuery.data} isLoading={kpisQuery.isLoading} />

        {approvalBanner && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between">
            <span>{approvalBanner}</span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 text-xs"
              onClick={() => setApprovalBanner(null)}
            >
              Dismiss
            </Button>
          </div>
        )}

        <SalesChannelsTable
          items={channelsQuery.data?.items ?? []}
          channelTypes={lookupsQuery.data?.channelTypes ?? []}
          total={channelsQuery.data?.total ?? 0}
          page={channelsQuery.data?.page ?? page}
          totalPages={channelsQuery.data?.totalPages ?? 1}
          isLoading={channelsQuery.isLoading}
          onLifecycleAction={(channel, action) => {
            setLifecycleError(null)
            setLifecycleModal({ channel, action })
          }}
        />

        <SalesChannelStatusModal
          open={Boolean(lifecycleModal.channel && lifecycleModal.action)}
          channel={lifecycleModal.channel}
          action={lifecycleModal.action}
          isPending={lifecycleMutation.isPending}
          error={lifecycleError}
          onClose={() => setLifecycleModal({ channel: null, action: null })}
          onConfirm={async (reason) => {
            await lifecycleMutation.mutateAsync(reason)
          }}
        />

        <ChannelTypeManagerModal
          open={isChannelTypeModalOpen}
          channelTypes={lookupsQuery.data?.channelTypes ?? []}
          isSubmitting={createTypeMutation.isPending}
          error={typeError}
          onClose={() => setChannelTypeModalOpen(false)}
          onCreateType={async (payload) => {
            await createTypeMutation.mutateAsync(payload)
          }}
        />

        <ChannelPendingApprovalsDrawer
          open={isPendingApprovalsDrawerOpen}
          requests={approvalsQuery.data?.items ?? []}
          isLoading={approvalsQuery.isLoading}
          isDeciding={decideApprovalMutation.isPending}
          error={approvalError}
          onClose={() => setPendingApprovalsDrawerOpen(false)}
          onDecide={async (approvalRequestId, decision, notes) => {
            await decideApprovalMutation.mutateAsync({
              approvalRequestId,
              decision,
              notes,
            })
          }}
        />
      </div>
    </ScreenGuard>
  )
}

