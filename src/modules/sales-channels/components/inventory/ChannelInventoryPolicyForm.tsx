import React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ShieldAlert, Save } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { UpdateChannelInventoryPolicyContractSchema } from '../../schemas/sales-channels-fulfillment.schema'
import type { SalesChannelInventoryPolicyDto } from '../../types/sales-channels.types'

interface ChannelInventoryPolicyFormProps {
  channelId: string
  policy: SalesChannelInventoryPolicyDto
  canManage: boolean
  isSaving: boolean
  errorMessage?: string | null
  onSave: (values: Record<string, unknown>) => Promise<void>
}

export function ChannelInventoryPolicyForm({
  channelId,
  policy,
  canManage,
  isSaving,
  errorMessage,
  onSave,
}: ChannelInventoryPolicyFormProps) {
  const { t } = useTranslation('sales-channels')
  const form = useForm({
    resolver: zodResolver(UpdateChannelInventoryPolicyContractSchema),
    defaultValues: {
      channelId,
      inventoryPolicy: policy.inventoryPolicy,
      safetyStock: policy.safetyStock,
      bufferQuantity: policy.bufferQuantity,
      maxSellableQuantity: policy.maxSellableQuantity ?? '',
      allowNegativeStock: false as const,
    },
  })

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="text-base">{t('inventory.policy.title')}</CardTitle>
          <p className="text-xs text-muted-foreground">
            {t('inventory.policy.subtitle')}
          </p>
        </div>
        <Badge variant="outline" className="gap-1 text-[11px] border-emerald-500 text-emerald-700 dark:text-emerald-300">
          <ShieldAlert className="h-3.5 w-3.5" />
          {t('inventory.policy.negativeStockLocked')}
        </Badge>
      </CardHeader>

      <CardContent>
        <form
          className="space-y-4 text-xs"
          onSubmit={form.handleSubmit(async (data) => {
            await onSave({
              channelId,
              inventoryPolicy: data.inventoryPolicy,
              safetyStock: data.safetyStock,
              bufferQuantity: data.bufferQuantity,
              maxSellableQuantity: data.maxSellableQuantity?.trim() || null,
              allowNegativeStock: false,
            })
          })}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <Label htmlFor="inv-policy-mode">{t('inventory.policy.fields.poolingMode')}</Label>
              <select
                id="inv-policy-mode"
                disabled={!canManage || isSaving}
                value={String(form.watch('inventoryPolicy'))}
                onChange={(e) =>
                  form.setValue(
                    'inventoryPolicy',
                    e.target.value as 'SHARED' | 'ALLOCATED' | 'PRIORITY_BASED'
                  )
                }
                className="h-9 w-full rounded-md border border-border bg-card px-2.5 text-xs"
              >
                <option value="SHARED">{t('inventoryPolicies.SHARED')}</option>
                <option value="ALLOCATED">{t('inventoryPolicies.ALLOCATED')}</option>
                <option value="PRIORITY_BASED">{t('inventoryPolicies.PRIORITY_BASED')}</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="inv-safety-stock">{t('fields.safetyStock')}</Label>
              <Input
                id="inv-safety-stock"
                disabled={!canManage || isSaving}
                {...form.register('safetyStock')}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="inv-buffer-qty">{t('fields.bufferQuantity')}</Label>
              <Input
                id="inv-buffer-qty"
                disabled={!canManage || isSaving}
                {...form.register('bufferQuantity')}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="inv-max-sellable">
                {t('inventory.policy.fields.maxSellableOptional')}
              </Label>
              <Input
                id="inv-max-sellable"
                placeholder={t('inventory.policy.placeholders.noCap')}
                disabled={!canManage || isSaving}
                {...form.register('maxSellableQuantity')}
              />
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-rose-700 dark:text-rose-200">
              {errorMessage}
            </div>
          )}

          {canManage && (
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={isSaving} className="gap-1.5">
                <Save className="h-3.5 w-3.5" />
                {isSaving ? t('inventory.policy.saving') : t('actions.saveInventoryPolicy')}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}

