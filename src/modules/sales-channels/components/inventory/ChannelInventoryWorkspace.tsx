import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  getChannelInventoryWorkspaceServerFn,
  updateChannelInventoryPolicyServerFn,
  upsertChannelAllocationServerFn,
} from '../../api/sales-channels-inventory.api'
import { UpdateChannelInventoryPolicyContractSchema } from '../../schemas/sales-channels-fulfillment.schema'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { ChannelAllocationsTable } from './ChannelAllocationsTable'
import { ChannelAvailabilityPreview } from './ChannelAvailabilityPreview'
import { ChannelInventoryPolicyForm } from './ChannelInventoryPolicyForm'

interface ChannelInventoryWorkspaceProps {
  channelId: string
}

export function ChannelInventoryWorkspace({ channelId }: ChannelInventoryWorkspaceProps) {
  const { t } = useTranslation('sales-channels')
  const queryClient = useQueryClient()
  const { hasPermission } = useAuthorization()
  const canManagePolicy = hasPermission('sales_channels.inventory.manage')
  const [policyError, setPolicyError] = useState<string | null>(null)
  const [allocationError, setAllocationError] = useState<string | null>(null)
  const [statusNotice, setStatusNotice] = useState<string | null>(null)

  const workspaceQuery = useQuery({
    queryKey: ['sales-channels', 'inventory', channelId],
    queryFn: () => getChannelInventoryWorkspaceServerFn({ data: { channelId } }),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'inventory', channelId] })
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'detail', channelId] })
  }

  const updatePolicyMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      updateChannelInventoryPolicyServerFn({
        data: UpdateChannelInventoryPolicyContractSchema.parse(payload),
      }),
    onSuccess: () => {
      setPolicyError(null)
      setStatusNotice(t('inventory.workspace.messages.policySaved'))
      invalidate()
    },
    onError: (err) => {
      setStatusNotice(null)
      setPolicyError(
        err instanceof Error ? err.message : t('inventory.workspace.errors.policySaveFailed')
      )
    },
  })

  const upsertAllocationMutation = useMutation({
    mutationFn: async (payload: {
      warehouseId: string
      productVariantId: string
      allocatedQuantity: string
      priority: number
      isActive: boolean
    }) => {
      const result = await upsertChannelAllocationServerFn({
        data: { channelId, ...payload },
      })
      return result
    },
    onSuccess: (result) => {
      setAllocationError(null)
      if (result && typeof result === 'object' && 'status' in result && result.status === 'PENDING_APPROVAL') {
        setStatusNotice(t('inventory.workspace.messages.allocationPendingApproval'))
      } else {
        setStatusNotice(t('inventory.workspace.messages.allocationUpdated'))
      }
      invalidate()
    },
    onError: (err) => {
      setStatusNotice(null)
      setAllocationError(
        err instanceof Error ? err.message : t('inventory.workspace.errors.allocationSaveFailed')
      )
    },
  })

  if (workspaceQuery.isLoading) {
    return (
      <div className="rounded-xl border border-border p-8 text-center text-xs text-muted-foreground">
        {t('inventory.workspace.loading')}
      </div>
    )
  }

  if (workspaceQuery.error || !workspaceQuery.data) {
    return (
      <div className="rounded-xl border border-red-300 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 p-6 text-xs text-red-700 dark:text-red-300">
        {workspaceQuery.error instanceof Error
          ? workspaceQuery.error.message
          : t('inventory.workspace.errors.loadFailed')}
      </div>
    )
  }

  const { policy, allocations, warehouses, variants } = workspaceQuery.data

  return (
    <div className="space-y-5">
      {statusNotice && (
        <div className="rounded-md border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          {statusNotice}
        </div>
      )}

      <ChannelInventoryPolicyForm
        channelId={channelId}
        policy={policy}
        canManage={canManagePolicy}
        isSaving={updatePolicyMutation.isPending}
        errorMessage={policyError}
        onSave={async (values) => {
          await updatePolicyMutation.mutateAsync(values)
        }}
      />

      <ChannelAllocationsTable
        allocations={allocations}
        warehouses={warehouses}
        variants={variants}
        isSaving={upsertAllocationMutation.isPending}
        errorMessage={allocationError}
        onUpsertAllocation={async (payload) => {
          await upsertAllocationMutation.mutateAsync(payload)
        }}
      />

      <ChannelAvailabilityPreview channelId={channelId} variants={variants} />
    </div>
  )
}

