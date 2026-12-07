import React, { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  getSalesChannelDetailServerFn,
  listSalesChannelLookupsServerFn,
  updateSalesChannelServerFn,
} from '@/modules/sales-channels/api/sales-channels-core.api'
import { SalesChannelFormWizard } from '@/modules/sales-channels/components/core/SalesChannelFormWizard'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'
import { useSalesChannelsStore } from '@/modules/sales-channels/stores/sales-channels.store'

export const Route = createFileRoute('/sales-channels/$channelId/edit')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales-channels:seo.editTitle'),
      description: i18n.t('sales-channels:seo.editDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: EditSalesChannelRoute,
})

function EditSalesChannelRoute() {
  const { t } = useTranslation('sales-channels')
  const { channelId } = Route.useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { setWizardStep } = useSalesChannelsStore()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const lookupsQuery = useQuery({
    queryKey: ['sales-channels', 'lookups'],
    queryFn: () => listSalesChannelLookupsServerFn(),
  })

  const detailQuery = useQuery({
    queryKey: ['sales-channels', 'detail', channelId],
    queryFn: () => getSalesChannelDetailServerFn({ data: { channelId } }),
  })

  const updateMutation = useMutation({
    mutationFn: async (values: Record<string, unknown>) =>
      updateSalesChannelServerFn({ data: { ...values, channelId } as never }),
    onSuccess: () => {
      setWizardStep(0)
      queryClient.invalidateQueries({ queryKey: ['sales-channels'] })
      navigate({ to: '/sales-channels/$channelId', params: { channelId } })
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof Error ? err.message : t('routes.edit.errorFallback')
      )
    },
  })

  return (
    <ScreenGuard screenKey="sales_channels.edit">
      <div className="p-6 max-w-5xl mx-auto">
        {detailQuery.isLoading ? (
          <div className="text-sm text-muted-foreground">
            {t('routes.edit.loading')}
          </div>
        ) : detailQuery.data ? (
          <SalesChannelFormWizard
            mode="edit"
            initialChannel={detailQuery.data}
            channelTypes={lookupsQuery.data?.channelTypes ?? []}
            currencies={lookupsQuery.data?.currencies ?? []}
            isSubmitting={updateMutation.isPending}
            errorMessage={errorMessage}
            onSubmit={async (values) => {
              setErrorMessage(null)
              await updateMutation.mutateAsync(values)
            }}
            onCancel={() => {
              setWizardStep(0)
              navigate({
                to: '/sales-channels/$channelId',
                params: { channelId },
              })
            }}
          />
        ) : null}
      </div>
    </ScreenGuard>
  )
}

