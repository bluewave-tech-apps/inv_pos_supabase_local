import React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { UpsertSalesChannelSettingsContractSchema } from '../../schemas/sales-channels-core.schema'
import type { SalesChannelSettingsDto } from '../../types/sales-channels.types'

interface SalesChannelSettingsFormProps {
  channelId: string
  settings: SalesChannelSettingsDto | null
  isSaving: boolean
  canUpdate: boolean
  errorMessage?: string | null
  onSave: (values: Record<string, unknown>) => Promise<void>
}

export function SalesChannelSettingsForm({
  channelId,
  settings,
  isSaving,
  canUpdate,
  errorMessage,
  onSave,
}: SalesChannelSettingsFormProps) {
  const { t } = useTranslation('sales-channels')
  const form = useForm({
    resolver: zodResolver(UpsertSalesChannelSettingsContractSchema),
    defaultValues: {
      channelId,
      allowGuestCheckout: settings?.allowGuestCheckout ?? false,
      requireCustomer: settings?.requireCustomer ?? true,
      allowDiscount: settings?.allowDiscount ?? true,
      allowReturns: settings?.allowReturns ?? true,
      allowBackorders: settings?.allowBackorders ?? false,
      minimumOrderAmount: settings?.minimumOrderAmount ?? '',
      maximumOrderAmount: settings?.maximumOrderAmount ?? '',
    },
  })

  const values = form.watch()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('core.settings.title')}</CardTitle>
        <CardDescription>
          {t('core.settings.description')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(async (data) => {
            await onSave({
              ...data,
              minimumOrderAmount: data.minimumOrderAmount || null,
              maximumOrderAmount: data.maximumOrderAmount || null,
            })
          })}
          className="space-y-4"
        >
          {errorMessage && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {errorMessage}
            </div>
          )}

          {[
            {
              key: 'allowGuestCheckout' as const,
              titleKey: 'fields.allowGuestCheckout',
              descKey: 'core.settings.toggles.allowGuestCheckout.description',
            },
            {
              key: 'requireCustomer' as const,
              titleKey: 'core.settings.toggles.requireCustomer.title',
              descKey: 'core.settings.toggles.requireCustomer.description',
            },
            {
              key: 'allowDiscount' as const,
              titleKey: 'core.settings.toggles.allowDiscount.title',
              descKey: 'core.settings.toggles.allowDiscount.description',
            },
            {
              key: 'allowReturns' as const,
              titleKey: 'fields.allowReturns',
              descKey: 'core.settings.toggles.allowReturns.description',
            },
            {
              key: 'allowBackorders' as const,
              titleKey: 'core.settings.toggles.allowBackorders.title',
              descKey: 'core.settings.toggles.allowBackorders.description',
            },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between rounded-lg border border-border p-3"
            >
              <div>
                <div className="text-sm font-medium">{t(item.titleKey)}</div>
                <div className="text-xs text-muted-foreground">{t(item.descKey)}</div>
              </div>
              <Switch
                disabled={!canUpdate}
                checked={Boolean(values[item.key])}
                onCheckedChange={(checked) => {
                  form.setValue(item.key, checked)
                  if (item.key === 'allowGuestCheckout' && checked) {
                    form.setValue('requireCustomer', false)
                  }
                  if (item.key === 'requireCustomer' && checked) {
                    form.setValue('allowGuestCheckout', false)
                  }
                }}
              />
            </div>
          ))}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="min-order">{t('fields.minimumOrderAmount')}</Label>
              <Input
                id="min-order"
                disabled={!canUpdate}
                placeholder="0.00"
                {...form.register('minimumOrderAmount')}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="max-order">{t('fields.maximumOrderAmount')}</Label>
              <Input
                id="max-order"
                disabled={!canUpdate}
                placeholder={t('core.settings.unlimitedPlaceholder')}
                {...form.register('maximumOrderAmount')}
              />
            </div>
          </div>

          {canUpdate && (
            <div className="flex justify-end">
              <Button type="submit" disabled={isSaving}>
                <Save className="h-4 w-4 me-1.5" />
                {isSaving ? t('core.actions.saving') : t('core.settings.saveButton')}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}

