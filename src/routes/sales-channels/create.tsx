import React, { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/hooks/use-toast'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  createSalesChannelServerFn,
  listSalesChannelLookupsServerFn,
} from '@/modules/sales-channels/api/sales-channels-core.api'
import { SalesChannelFormWizard } from '@/modules/sales-channels/components/core/SalesChannelFormWizard'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'
import { useSalesChannelsStore } from '@/modules/sales-channels/stores/sales-channels.store'

export const Route = createFileRoute('/sales-channels/create')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Create Sales Channel',
      description: 'Register a new internal or external sales channel in the omnichannel registry.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: CreateSalesChannelRoute,
})

function CreateSalesChannelRoute() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { setWizardStep } = useSalesChannelsStore()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const lookupsQuery = useQuery({
    queryKey: ['sales-channels', 'lookups'],
    queryFn: () => listSalesChannelLookupsServerFn(),
  })

  const createMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) =>
      createSalesChannelServerFn({ data: values as never }),
    onSuccess: (created) => {
      setWizardStep(0)
      toast({
        title: 'Sales channel created',
        description: `${created.name} (${created.code}) has been registered.`,
      })
      queryClient.invalidateQueries({ queryKey: ['sales-channels'] })
      navigate({
        to: '/sales-channels/$channelId',
        params: { channelId: created.id },
      })
    },
    onError: (err) => {
      const msg =
        err instanceof Error ? err.message : 'Failed to create sales channel'
      setErrorMessage(msg)
      toast({
        title: 'Channel creation failed',
        description: msg,
        variant: 'destructive',
      })
    },
  })

  return (
    <ScreenGuard screenKey="sales_channels.create">
      <div className="p-6 max-w-5xl mx-auto">
        <SalesChannelFormWizard
          mode="create"
          channelTypes={lookupsQuery.data?.channelTypes ?? []}
          currencies={lookupsQuery.data?.currencies ?? []}
          activePriceLists={lookupsQuery.data?.activePriceLists ?? []}
          isSubmitting={createMutation.isPending}
          errorMessage={errorMessage}
          onSubmit={async (values) => {
            setErrorMessage(null)
            await createMutation.mutateAsync(values)
          }}
          onCancel={() => {
            setWizardStep(0)
            navigate({ to: '/sales-channels' })
          }}
        />
      </div>
    </ScreenGuard>
  )
}

