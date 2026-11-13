import React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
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
        <CardTitle className="text-base">Order Workflow & Reservation Rules</CardTitle>
        <CardDescription>
          Define reservation timing, confirmation rules, partial fulfillment, and outbound shipment trigger stage.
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
              <Label htmlFor="reservation-policy">Stock Reservation Policy</Label>
              <select
                id="reservation-policy"
                disabled={!canUpdate}
                value={values.reservationPolicy}
                onChange={(e) =>
                  form.setValue('reservationPolicy', e.target.value as never)
                }
                className="h-9 w-full rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-3 text-sm"
              >
                <option value="RESERVE_ON_CHECKOUT">RESERVE_ON_CHECKOUT</option>
                <option value="RESERVE_ON_CONFIRMATION">RESERVE_ON_CONFIRMATION</option>
                <option value="MANUAL_RESERVATION">MANUAL_RESERVATION</option>
                <option value="NONE">NONE</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="shipment-stage">Shipment Dispatch Trigger Stage</Label>
              <select
                id="shipment-stage"
                disabled={!canUpdate}
                value={values.shipmentTriggerStage}
                onChange={(e) =>
                  form.setValue('shipmentTriggerStage', e.target.value as never)
                }
                className="h-9 w-full rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-3 text-sm"
              >
                <option value="MANUAL">MANUAL</option>
                <option value="ON_ORDER_CONFIRMATION">ON_ORDER_CONFIRMATION</option>
                <option value="ON_PAYMENT_CAPTURED">ON_PAYMENT_CAPTURED</option>
                <option value="ON_PACKING_COMPLETED">ON_PACKING_COMPLETED</option>
                <option value="ON_INVOICE_POSTED">ON_INVOICE_POSTED</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reservation-expiry">Reservation Expiry (Minutes)</Label>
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
              title: 'Require Payment Before Order Confirmation',
              desc: 'Reject order confirmation until payment is settled.',
            },
            {
              key: 'autoConfirmOrders' as const,
              title: 'Auto-Confirm Validated Orders',
              desc: 'Automatically confirm valid orders on creation when stock and payment pass.',
            },
            {
              key: 'allowPartialFulfillment' as const,
              title: 'Allow Partial Fulfillment',
              desc: 'Permits split shipments across multiple warehouses or batches.',
            },
            {
              key: 'allowOrderCancellation' as const,
              title: 'Allow Order Cancellation',
              desc: 'Enables operator or webhook order cancellation workflows.',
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
                onCheckedChange={(checked) => form.setValue(item.key, checked)}
              />
            </div>
          ))}

          {canUpdate && (
            <div className="flex justify-end">
              <Button type="submit" disabled={isSaving}>
                <Save className="h-4 w-4 mr-1.5" />
                {isSaving ? 'Saving...' : 'Save Order Workflow Rules'}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}

