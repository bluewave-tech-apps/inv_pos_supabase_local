import React from 'react'
import { PauseCircle, PlayCircle, StopCircle } from 'lucide-react'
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
  return (
    <Dialog open={listing !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>Listing Inspector & Overrides</span>
            {listing && (
              <Badge variant="outline" className="text-[11px]">
                {listing.listingStatus}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            {listing
              ? `${listing.productCode ?? listing.productId} — ${listing.productName ?? ''}${
                  listing.variantSku ? ` • Variant ${listing.variantSku}` : ''
                }`
              : ''}
          </DialogDescription>
        </DialogHeader>

        {listing && (
          <div className="space-y-5">
            <div className="rounded-lg border border-slate-200 dark:border-[#1e2638] p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Central Product Status:</span>
                <span className="font-medium">{listing.productStatus ?? 'UNKNOWN'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Last Published:</span>
                <span>
                  {listing.publishedAt
                    ? new Date(listing.publishedAt).toLocaleString()
                    : 'Never'}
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
                      Publish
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
                      Unpublish (Keep External IDs)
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
                      Suspend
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

