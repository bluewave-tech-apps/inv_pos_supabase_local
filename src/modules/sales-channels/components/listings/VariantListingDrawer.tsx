import React from 'react'
import { PauseCircle, PlayCircle, StopCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import type { SalesChannelListingDto } from '../../types/sales-channels.types'
import { ListingOverridesForm } from './ListingOverridesForm'

interface VariantListingDrawerProps {
  channelId: string
  listing: SalesChannelListingDto | null
  canManage: boolean
  isMutating: boolean
  errorMessage?: string | null
  onClose: () => void
  onSaveOverrides: (values: Record<string, unknown>) => Promise<void>
  onTransition: (
    listing: SalesChannelListingDto,
    action: 'publish' | 'unpublish' | 'suspend'
  ) => Promise<void>
}

export function VariantListingDrawer({
  channelId,
  listing,
  canManage,
  isMutating,
  errorMessage,
  onClose,
  onSaveOverrides,
  onTransition,
}: VariantListingDrawerProps) {
  const { t, i18n } = useTranslation('sales-channels')
  const locale = i18n.language?.startsWith('ar') ? 'ar-EG' : 'en-US'

  return (
    <Dialog open={listing !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>{t('listings.drawer.title')}</span>
            {listing && (
              <Badge variant="outline" className="text-[11px]">
                {t(`listingStatuses.${listing.listingStatus}`, {
                  defaultValue: listing.listingStatus,
                })}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            {listing
              ? listing.variantSku
                ? t('listings.drawer.subtitleWithVariant', {
                    code: listing.productCode ?? listing.productId,
                    name: listing.productName ?? '',
                    sku: listing.variantSku,
                  })
                : t('listings.drawer.subtitle', {
                    code: listing.productCode ?? listing.productId,
                    name: listing.productName ?? '',
                  })
              : ''}
          </DialogDescription>
        </DialogHeader>

        {listing && (
          <div className="space-y-5">
            <div className="rounded-lg border border-border p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t('listings.drawer.centralStatusLabel')}
                </span>
                <span className="font-medium">
                  {listing.productStatus
                    ? t(`statuses.${listing.productStatus}`, {
                        defaultValue: listing.productStatus,
                      })
                    : t('listings.common.unknown')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t('listings.drawer.lastPublishedLabel')}
                </span>
                <span>
                  {listing.publishedAt
                    ? new Date(listing.publishedAt).toLocaleString(locale)
                    : t('listings.drawer.neverPublished')}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                {listing.listingStatus !== 'PUBLISHED' && (
                  <PermissionGate permission="sales_channels.listings.publish">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      disabled={isMutating}
                      onClick={() => onTransition(listing, 'publish')}
                    >
                      <PlayCircle className="h-3.5 w-3.5 text-emerald-500" />
                      {t('listings.drawer.actions.publish')}
                    </Button>
                  </PermissionGate>
                )}
                {listing.listingStatus === 'PUBLISHED' && (
                  <PermissionGate permission="sales_channels.listings.unpublish">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      disabled={isMutating}
                      onClick={() => onTransition(listing, 'unpublish')}
                    >
                      <PauseCircle className="h-3.5 w-3.5 text-amber-500" />
                      {t('listings.drawer.actions.unpublish')}
                    </Button>
                  </PermissionGate>
                )}
                {listing.listingStatus !== 'SUSPENDED' && (
                  <PermissionGate permission="sales_channels.listings.unpublish">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      disabled={isMutating}
                      onClick={() => onTransition(listing, 'suspend')}
                    >
                      <StopCircle className="h-3.5 w-3.5 text-rose-500" />
                      {t('listings.drawer.actions.suspend')}
                    </Button>
                  </PermissionGate>
                )}
              </div>
            </div>

            <ListingOverridesForm
              key={listing.id}
              channelId={channelId}
              listing={listing}
              canManage={canManage}
              isSaving={isMutating}
              errorMessage={errorMessage}
              onSave={onSaveOverrides}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

