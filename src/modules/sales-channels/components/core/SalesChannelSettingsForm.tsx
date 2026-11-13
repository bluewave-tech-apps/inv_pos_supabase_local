import React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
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
        <CardTitle className="text-base">General Commercial Policies</CardTitle>
        <CardDescription>
          Control customer requirements, discounts, returns, backorders, and order value thresholds for this channel.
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
              title: 'Allow Guest Checkout',
              desc: 'Permits anonymous orders without a registered customer record.',
            },
            {
              key: 'requireCustomer' as const,
              title: 'Require Identified Customer',
              desc: 'Mandatory Customer Master link at checkout (mutually exclusive with guest checkout).',
            },
            {
              key: 'allowDiscount' as const,
              title: 'Allow Discounts & Coupons',
              desc: 'Enables promotional rules and coupon application on this channel.',
            },
            {
              key: 'allowReturns' as const,
              title: 'Allow Returns',
              desc: 'Enables SalesReturn creation attributed to this channel.',
            },
            {
              key: 'allowBackorders' as const,
              title: 'Allow Backorders',
              desc: 'Allows confirming orders pending incoming replenishment (Central negative stock stays forbidden).',
            },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-[#1e2638] p-3"
            >
              <div>
                <div className="text-sm font-medium">{item.title}</div>
                <div className="text-xs text-muted-foreground">{item.desc}</div>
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
              <Label htmlFor="min-order">Minimum Order Amount</Label>
              <Input
                id="min-order"
                disabled={!canUpdate}
                placeholder="0.00"
                {...form.register('minimumOrderAmount')}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="max-order">Maximum Order Amount</Label>
              <Input
                id="max-order"
                disabled={!canUpdate}
                placeholder="Unlimited"
                {...form.register('maximumOrderAmount')}
              />
            </div>
          </div>

          {canUpdate && (
            <div className="flex justify-end">
              <Button type="submit" disabled={isSaving}>
                <Save className="h-4 w-4 mr-1.5" />
                {isSaving ? 'Saving...' : 'Save Commercial Settings'}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}

