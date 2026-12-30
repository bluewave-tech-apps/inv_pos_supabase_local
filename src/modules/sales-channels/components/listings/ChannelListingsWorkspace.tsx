import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PackagePlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  bulkTransitionChannelListingsServerFn,
  listCatalogFilterLookupsServerFn,
  listChannelListingsServerFn,
  publishChannelListingServerFn,
  suspendChannelListingServerFn,
  unpublishChannelListingServerFn,
  updateChannelListingServerFn,
} from '../../api/sales-channels-listings.api'
import { useSalesChannelsStore } from '../../stores/sales-channels.store'
import type {
  SalesChannelListingDto,
  SalesChannelListingStatus,
} from '../../types/sales-channels.types'
import { BulkListingActionBar } from './BulkListingActionBar'
import { ChannelListingsTable } from './ChannelListingsTable'
import { PublishProductsModal } from './PublishProductsModal'
import { VariantListingDrawer } from './VariantListingDrawer'

interface ChannelListingsWorkspaceProps {
  channelId: string
}

export function ChannelListingsWorkspace({ channelId }: ChannelListingsWorkspaceProps) {
  const { t } = useTranslation('sales-channels')
  const queryClient = useQueryClient()
  const { hasPermission } = useAuthorization()
  const canManage = hasPermission('sales_channels.listings.update')

  const {
    selectedListingIds,
    toggleListingSelection,
    setSelectedListingIds,
    clearListingSelection,
  } = useSalesChannelsStore()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<SalesChannelListingStatus | 'ALL'>('ALL')
  const [page, setPage] = useState(1)
  const [isPickerOpen, setPickerOpen] = useState(false)
  const [activeListing, setActiveListing] = useState<SalesChannelListingDto | null>(null)
  const [bannerMessage, setBannerMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const listingsQuery = useQuery({
    queryKey: ['sales-channels', 'listings', channelId, search, statusFilter, page],
    queryFn: () =>
      listChannelListingsServerFn({
        data: {
          channelId,
          search: search.trim() || undefined,
          listingStatus: statusFilter === 'ALL' ? undefined : statusFilter,
          page,
          pageSize: 25,
        },
      }),
  })

  const lookupsQuery = useQuery({
    queryKey: ['sales-channels', 'catalog-lookups', channelId],
    queryFn: () => listCatalogFilterLookupsServerFn({ data: { channelId } }),
  })

  const invalidateListings = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'listings', channelId] })
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'detail', channelId] })
    queryClient.invalidateQueries({
      queryKey: ['sales-channels', 'catalog-picker', channelId],
    })
  }

  const updateOverridesMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      updateChannelListingServerFn({ data: values as never }),
    onSuccess: (updated) => {
      setErrorMessage(null)
      setActiveListing(updated)
      invalidateListings()
    },
    onError: (err) =>
      setErrorMessage(
        err instanceof Error ? err.message : t('listings.workspace.errors.updateOverridesFailed')
      ),
  })

  const transitionMutation = useMutation({
    mutationFn: async (input: {
      listingId: string
      action: 'publish' | 'unpublish' | 'suspend'
    }) => {
      if (input.action === 'publish') {
        return publishChannelListingServerFn({
          data: { channelId, listingId: input.listingId },
        })
      }
      if (input.action === 'unpublish') {
        return unpublishChannelListingServerFn({
          data: { channelId, listingId: input.listingId },
        })
      }
      return suspendChannelListingServerFn({
        data: { channelId, listingId: input.listingId },
      })
    },
    onSuccess: (updated) => {
      setErrorMessage(null)
      if (activeListing?.id === updated.id) {
        setActiveListing(updated)
      }
      invalidateListings()
    },
    onError: (err) =>
      setErrorMessage(
        err instanceof Error ? err.message : t('listings.workspace.errors.transitionFailed')
      ),
  })

  const bulkMutation = useMutation({
    mutationFn: (payload: {
      targetStatus: 'PUBLISHED' | 'UNPUBLISHED' | 'SUSPENDED'
      items: Array<{ productId: string; productVariantId: string | null }>
      reason?: string
    }) =>
      bulkTransitionChannelListingsServerFn({
        data: { channelId, ...payload },
      }),
    onSuccess: (res) => {
      setErrorMessage(null)
      if (res.pendingApprovalRequestId) {
        setBannerMessage(
          t('listings.workspace.messages.bulkPendingApproval', {
            requestId: res.pendingApprovalRequestId,
          })
        )
      } else {
        setBannerMessage(
          t('listings.workspace.messages.bulkProcessed', {
            succeeded: res.succeededCount,
            failed: res.failedCount,
          })
        )
      }
      clearListingSelection()
      setPickerOpen(false)
      invalidateListings()
    },
    onError: (err) =>
      setErrorMessage(
        err instanceof Error ? err.message : t('listings.workspace.errors.bulkFailed')
      ),
  })

  const items = listingsQuery.data?.items ?? []

  const handleBulkSelected = async (
    targetStatus: 'PUBLISHED' | 'UNPUBLISHED' | 'SUSPENDED'
  ) => {
    const selectedItems = items
      .filter((item) => selectedListingIds.includes(item.id))
      .map((item) => ({
        productId: item.productId,
        productVariantId: item.productVariantId,
      }))

    if (selectedItems.length === 0) return
    await bulkMutation.mutateAsync({
      targetStatus,
      items: selectedItems,
      reason: t('listings.workspace.auditReasons.bulkStatusChange', {
        status: t(`listingStatuses.${targetStatus}`, { defaultValue: targetStatus }),
      }),
    })
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-base">{t('listings.workspace.title')}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {t('listings.workspace.subtitle')}
            </p>
          </div>
          <PermissionGate permission="sales_channels.listings.create">
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setErrorMessage(null)
                setPickerOpen(true)
              }}
            >
              <PackagePlus className="h-4 w-4" />
              {t('actions.publishProduct')}
            </Button>
          </PermissionGate>
        </CardHeader>

        <CardContent className="space-y-4">
          {bannerMessage && (
            <div className="rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
              <span>{bannerMessage}</span>
              <button
                type="button"
                className="underline text-[11px]"
                onClick={() => setBannerMessage(null)}
              >
                {t('listings.workspace.dismiss')}
              </button>
            </div>
          )}

          {errorMessage && !activeListing && !isPickerOpen && (
            <div className="rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {errorMessage}
            </div>
          )}

          <BulkListingActionBar
            selectedCount={selectedListingIds.length}
            isProcessing={bulkMutation.isPending}
            onBulkAction={handleBulkSelected}
            onClearSelection={clearListingSelection}
          />

          <ChannelListingsTable
            items={items}
            total={listingsQuery.data?.total ?? 0}
            page={listingsQuery.data?.page ?? page}
            totalPages={listingsQuery.data?.totalPages ?? 1}
            isLoading={listingsQuery.isLoading}
            search={search}
            statusFilter={statusFilter}
            selectedIds={selectedListingIds}
            onSearchChange={(val) => {
              setSearch(val)
              setPage(1)
            }}
            onStatusFilterChange={(val) => {
              setStatusFilter(val)
              setPage(1)
            }}
            onPageChange={setPage}
            onToggleSelect={toggleListingSelection}
            onToggleSelectAllVisible={(checked) => {
              if (checked) {
                setSelectedListingIds(items.map((i) => i.id))
              } else {
                clearListingSelection()
              }
            }}
            onInspect={(listing) => {
              setErrorMessage(null)
              setActiveListing(listing)
            }}
            onQuickTransition={(listing, action) => {
              setErrorMessage(null)
              transitionMutation.mutate({ listingId: listing.id, action })
            }}
          />
        </CardContent>
      </Card>

      <PublishProductsModal
        open={isPickerOpen}
        channelId={channelId}
        categories={lookupsQuery.data?.categories ?? []}
        brands={lookupsQuery.data?.brands ?? []}
        isSubmitting={bulkMutation.isPending}
        errorMessage={isPickerOpen ? errorMessage : null}
        onClose={() => setPickerOpen(false)}
        onSubmitBatch={async (payload) => {
          await bulkMutation.mutateAsync(payload)
        }}
      />

      <VariantListingDrawer
        channelId={channelId}
        listing={activeListing}
        canManage={canManage}
        isMutating={updateOverridesMutation.isPending || transitionMutation.isPending}
        errorMessage={activeListing ? errorMessage : null}
        onClose={() => setActiveListing(null)}
        onSaveOverrides={async (vals) => {
          await updateOverridesMutation.mutateAsync(vals)
        }}
        onTransition={async (listing, action) => {
          await transitionMutation.mutateAsync({ listingId: listing.id, action })
        }}
      />
    </div>
  )
}

