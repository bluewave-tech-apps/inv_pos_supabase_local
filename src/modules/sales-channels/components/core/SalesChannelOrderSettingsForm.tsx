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
import { UpsertSalesChannelOrderSettingsContractSchema } from '../../schemas/sales-channels-core.schema'
import type { SalesChannelOrderSettingsDto } from '../../types/sales-channels.types'

interface SalesChannelOrderSettingsFormProps {
  channelId: string
  orderSettings: SalesChannelOrderSettingsDto | null
  isSaving: boolean
  canUpdate: boolean
  errorMessage?: string | null
  onSave: (values: Record<string, unknown>) => Promise<void>
}

export function SalesChannelOrderSettingsForm({
  channelId,
  orderSettings,
  isSaving,
  canUpdate,
  errorMessage,
  onSave,
}: SalesChannelOrderSettingsFormProps) {
  const { t } = useTranslation('sales-channels')
  const form = useForm({
    resolver: zodResolver(UpsertSalesChannelOrderSettingsContractSchema),
    defaultValues: {
      channelId,
      requirePaymentBeforeConfirmation:
        orderSettings?.requirePaymentBeforeConfirmation ?? false,
      reservationPolicy:
        orderSettings?.reservationPolicy ?? 'RESERVE_ON_CONFIRMATION',
      reservationExpiryMinutes: orderSettings?.reservationExpiryMinutes ?? 30,
      allowPartialFulfillment: orderSettings?.allowPartialFulfillment ?? true,
      allowOrderCancellation: orderSettings?.allowOrderCancellation ?? true,
      autoConfirmOrders: orderSettings?.autoConfirmOrders ?? false,
      shipmentTriggerStage:
        orderSettings?.shipmentTriggerStage ?? 'ON_ORDER_CONFIRMATION',
    },
  })

  const values = form.watch()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('core.orderSettings.title')}</CardTitle>
        <CardDescription>
          {t('core.orderSettings.description')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(async (data) => {
            await onSave(data as Record<string, unknown>)
          })}
          className="space-y-4"
        >
          {errorMessage && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="reservation-policy">{t('fields.reservationPolicy')}</Label>
              <select
                id="reservation-policy"
                disabled={!canUpdate}
                value={values.reservationPolicy}
                onChange={(e) =>
                  form.setValue('reservationPolicy', e.target.value as never)
                }
                className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm"
              >
                <option value="RESERVE_ON_CHECKOUT">
                  {t('reservationPolicies.RESERVE_ON_CHECKOUT')}
                </option>
                <option value="RESERVE_ON_CONFIRMATION">
                  {t('reservationPolicies.RESERVE_ON_CONFIRMATION')}
                </option>
                <option value="MANUAL_RESERVATION">
                  {t('reservationPolicies.MANUAL_RESERVATION')}
                </option>
                <option value="NONE">
                  {t('reservationPolicies.NONE')}
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="shipment-stage">{t('fields.shipmentTriggerStage')}</Label>
              <select
                id="shipment-stage"
                disabled={!canUpdate}
                value={values.shipmentTriggerStage}
                onChange={(e) =>
                  form.setValue('shipmentTriggerStage', e.target.value as never)
                }
                className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm"
              >
                <option value="MANUAL">
                  {t('shipmentTriggerStages.MANUAL')}
                </option>
                <option value="ON_ORDER_CONFIRMATION">
                  {t('shipmentTriggerStages.ON_ORDER_CONFIRMATION')}
                </option>
                <option value="ON_PAYMENT_CAPTURED">
                  {t('shipmentTriggerStages.ON_PAYMENT_CAPTURED')}
                </option>
                <option value="ON_PACKING_COMPLETED">
                  {t('shipmentTriggerStages.ON_PACKING_COMPLETED')}
                </option>
                <option value="ON_INVOICE_POSTED">
                  {t('shipmentTriggerStages.ON_INVOICE_POSTED')}
                </option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reservation-expiry">
              {t('fields.reservationExpiryMinutes')}
            </Label>
            <Input
              id="reservation-expiry"
              type="number"
              disabled={!canUpdate}
              {...form.register('reservationExpiryMinutes', {
                valueAsNumber: true,
              })}
            />
          </div>

          {[
            {
              key: 'requirePaymentBeforeConfirmation' as const,
              titleKey: 'core.orderSettings.toggles.requirePaymentBeforeConfirmation.title',
              descKey: 'core.orderSettings.toggles.requirePaymentBeforeConfirmation.description',
            },
            {
              key: 'autoConfirmOrders' as const,
              titleKey: 'core.orderSettings.toggles.autoConfirmOrders.title',
              descKey: 'core.orderSettings.toggles.autoConfirmOrders.description',
            },
            {
              key: 'allowPartialFulfillment' as const,
              titleKey: 'core.orderSettings.toggles.allowPartialFulfillment.title',
              descKey: 'core.orderSettings.toggles.allowPartialFulfillment.description',
            },
            {
              key: 'allowOrderCancellation' as const,
              titleKey: 'core.orderSettings.toggles.allowOrderCancellation.title',
              descKey: 'core.orderSettings.toggles.allowOrderCancellation.description',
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
                onCheckedChange={(checked) => form.setValue(item.key, checked)}
              />
            </div>
          ))}

          {canUpdate && (
            <div className="flex justify-end">
              <Button type="submit" disabled={isSaving}>
                <Save className="h-4 w-4 me-1.5" />
                {isSaving ? t('core.actions.saving') : t('core.orderSettings.saveButton')}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}

