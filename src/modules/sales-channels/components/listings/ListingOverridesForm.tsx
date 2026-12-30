import React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Save } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { UpdateChannelListingContractSchema } from '../../schemas/sales-channels-listings.schema'
import type { SalesChannelListingDto } from '../../types/sales-channels.types'

interface ListingOverridesFormProps {
  channelId: string
  listing: SalesChannelListingDto
  canManage: boolean
  isSaving: boolean
  errorMessage?: string | null
  onSave: (values: Record<string, unknown>) => Promise<void>
}

export function ListingOverridesForm({
  channelId,
  listing,
  canManage,
  isSaving,
  errorMessage,
  onSave,
}: ListingOverridesFormProps) {
  const { t } = useTranslation('sales-channels')
  const form = useForm({
    resolver: zodResolver(UpdateChannelListingContractSchema),
    defaultValues: {
      channelId,
      listingId: listing.id,
      displayName: listing.displayName ?? '',
      descriptionOverride: listing.descriptionOverride ?? '',
      externalProductId: listing.externalProductId ?? '',
      externalSku: listing.externalSku ?? '',
    },
  })

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit(async (data) => {
        await onSave({
          channelId: data.channelId,
          listingId: data.listingId,
          displayName: data.displayName?.trim() || null,
          descriptionOverride: data.descriptionOverride?.trim() || null,
          externalProductId: data.externalProductId?.trim() || null,
          externalSku: data.externalSku?.trim() || null,
        })
      })}
    >
      <div className="space-y-1.5">
        <Label htmlFor="listing-display-name">
          {t('listings.overridesForm.fields.displayName')}
        </Label>
        <Input
          id="listing-display-name"
          placeholder={
            listing.productName ?? t('listings.overridesForm.placeholders.displayName')
          }
          disabled={!canManage || isSaving}
          {...form.register('displayName')}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="listing-description">
          {t('listings.overridesForm.fields.description')}
        </Label>
        <Textarea
          id="listing-description"
          rows={4}
          placeholder={t('listings.overridesForm.placeholders.description')}
          disabled={!canManage || isSaving}
          {...form.register('descriptionOverride')}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="listing-ext-product-id">
            {t('listings.overridesForm.fields.externalProductId')}
          </Label>
          <Input
            id="listing-ext-product-id"
            placeholder={t('listings.overridesForm.placeholders.externalProductId')}
            disabled={!canManage || isSaving}
            {...form.register('externalProductId')}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="listing-ext-sku">
            {t('listings.overridesForm.fields.externalSku')}
          </Label>
          <Input
            id="listing-ext-sku"
            placeholder={t('listings.overridesForm.placeholders.externalSku')}
            disabled={!canManage || isSaving}
            {...form.register('externalSku')}
          />
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
          {errorMessage}
        </div>
      )}

      {canManage && (
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={isSaving} className="gap-1.5">
            <Save className="h-3.5 w-3.5" />
            {isSaving ? t('listings.overridesForm.saving') : t('listings.overridesForm.save')}
          </Button>
        </div>
      )}
    </form>
  )
}

