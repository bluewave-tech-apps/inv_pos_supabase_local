import React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  CreateSalesChannelContractSchema,
  UpdateSalesChannelContractSchema,
} from '../../schemas/sales-channels-core.schema'
import { useSalesChannelsStore } from '../../stores/sales-channels.store'
import type {
  SalesChannelDetailDto,
  SalesChannelTypeDto,
} from '../../types/sales-channels.types'

export interface CurrencyOption {
  id: number
  code: string
  name: string
  symbol: string | null
  decimalPlaces?: number
  isBase?: boolean
}

interface SalesChannelFormWizardProps {
  mode: 'create' | 'edit'
  initialChannel?: SalesChannelDetailDto | null
  channelTypes: SalesChannelTypeDto[]
  currencies: CurrencyOption[]
  isSubmitting: boolean
  errorMessage?: string | null
  onSubmit: (values: Record<string, unknown>) => Promise<void>
  onCancel: () => void
}

export function SalesChannelFormWizard({
  mode,
  initialChannel,
  channelTypes,
  currencies,
  isSubmitting,
  errorMessage,
  onSubmit,
  onCancel,
}: SalesChannelFormWizardProps) {
  const { t } = useTranslation('sales-channels')
  const { wizardStep, setWizardStep } = useSalesChannelsStore()

  const baseCurrencyId =
    currencies.find((c) => c.isBase)?.id ?? currencies[0]?.id ?? 1

  const form = useForm({
    resolver: zodResolver(
      mode === 'create'
        ? CreateSalesChannelContractSchema
        : UpdateSalesChannelContractSchema
    ),
    defaultValues:
      mode === 'edit' && initialChannel
        ? {
            channelId: initialChannel.id,
            name: initialChannel.name,
            nameAr: initialChannel.nameAr ?? '',
            description: initialChannel.description ?? '',
            isInternal: initialChannel.isInternal,
            defaultCurrencyId: initialChannel.defaultCurrencyId,
          }
        : {
            code: '',
            name: '',
            nameAr: '',
            channelTypeCode: channelTypes[0]?.code ?? 'E_COMMERCE',
            description: '',
            status: 'DRAFT' as 'DRAFT' | 'ACTIVE',
            isInternal: channelTypes[0]?.defaultIsInternal ?? false,
            defaultCurrencyId: baseCurrencyId,
          },
  })

  const values = form.watch()
  const steps = ['Identity', 'Classification & Currency', 'Review & Save']

  const handleChannelTypeSelect = (code: string) => {
    form.setValue('channelTypeCode', code)
    const ct = channelTypes.find((c) => c.code === code)
    if (ct) {
      form.setValue('isInternal', ct.defaultIsInternal)
    }
  }

  return (
    <Card className="max-w-3xl mx-auto">
      <CardHeader className="border-b border-slate-200 dark:border-[#1e2638]">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <Store className="h-5 w-5 text-amber-500" />
            {mode === 'create'
              ? t('wizard.createTitle', { defaultValue: 'Register Sales Channel' })
              : t('wizard.editTitle', { defaultValue: 'Edit Sales Channel' })}
          </CardTitle>
          <div className="flex items-center gap-1.5 text-xs">
            {steps.map((label, idx) => (
              <span
                key={label}
                className={`px-2 py-0.5 rounded-full border ${
                  idx === wizardStep
                    ? 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-medium'
                    : 'border-slate-200 dark:border-[#222d42] text-muted-foreground'
                }`}
              >
                {idx + 1}. {label}
              </span>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6">
        <form
          onSubmit={form.handleSubmit(async (data) => {
            await onSubmit(data as Record<string, unknown>)
          })}
          className="space-y-6"
        >
          {errorMessage && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {errorMessage}
            </div>
          )}

          {wizardStep === 0 && (
            <motion.div
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-4"
            >
              {mode === 'create' && (
                <div className="space-y-1.5">
                  <Label htmlFor="channel-code">Channel Code (Uppercase)</Label>
                  <Input
                    id="channel-code"
                    placeholder="ECOM_EG_MAIN"
                    {...form.register('code', {
                      setValueAs: (v: string) => (v ? v.toUpperCase().trim() : v),
                    })}
                  />
                  {form.formState.errors.code && (
                    <p className="text-xs text-destructive">
                      {String(form.formState.errors.code.message)}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="channel-name">Channel Name (EN)</Label>
                  <Input
                    id="channel-name"
                    placeholder="Official Online Store"
                    {...form.register('name')}
                  />
                  {form.formState.errors.name && (
                    <p className="text-xs text-destructive">
                      {String(form.formState.errors.name.message)}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="channel-name-ar">Channel Name (AR)</Label>
                  <Input
                    id="channel-name-ar"
                    dir="rtl"
                    placeholder="المتجر الإلكتروني الرسمي"
                    {...form.register('nameAr')}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="channel-desc">Commercial Description</Label>
                <Textarea
                  id="channel-desc"
                  rows={3}
                  placeholder="Describe channel operational scope, customer segment, or storefront..."
                  {...form.register('description')}
                />
              </div>
            </motion.div>
          )}

          {wizardStep === 1 && (
            <motion.div
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-4"
            >
              {mode === 'create' && (
                <div className="space-y-1.5">
                  <Label htmlFor="channel-type">Channel Type</Label>
                  <select
                    id="channel-type"
                    value={String(values.channelTypeCode ?? '')}
                    onChange={(e) => handleChannelTypeSelect(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-3 text-sm"
                  >
                    {channelTypes.map((ct) => (
                      <option key={ct.id} value={ct.code}>
                        {ct.name} ({ct.code}){ct.isSystem ? '' : ' • Custom'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="channel-currency">Default Settlement Currency</Label>
                <select
                  id="channel-currency"
                  value={String(values.defaultCurrencyId ?? baseCurrencyId)}
                  onChange={(e) =>
                    form.setValue('defaultCurrencyId', Number(e.target.value))
                  }
                  className="h-9 w-full rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-3 text-sm"
                >
                  {currencies.map((cur) => (
                    <option key={cur.id} value={cur.id}>
                      {cur.code} — {cur.name}{cur.symbol ? ` (${cur.symbol})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-[#1e2638] p-3">
                <div>
                  <div className="text-sm font-medium">Internal Enterprise Channel</div>
                  <div className="text-xs text-muted-foreground">
                    Enable for POS/B2B/Direct Sales channels; disable for public storefronts & marketplaces.
                  </div>
                </div>
                <Switch
                  checked={Boolean(values.isInternal)}
                  onCheckedChange={(checked) => form.setValue('isInternal', checked)}
                />
              </div>

              {mode === 'create' && (
                <div className="space-y-1.5">
                  <Label htmlFor="initial-status">Initial Lifecycle Status</Label>
                  <select
                    id="initial-status"
                    value={String(values.status ?? 'DRAFT')}
                    onChange={(e) =>
                      form.setValue('status', e.target.value as 'DRAFT' | 'ACTIVE')
                    }
                    className="h-9 w-full rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-3 text-sm"
                  >
                    <option value="DRAFT">DRAFT (Configure before activation)</option>
                    <option value="ACTIVE">
                      ACTIVE (Immediate or pending ApprovalPolicy review)
                    </option>
                  </select>
                </div>
              )}
            </motion.div>
          )}

          {wizardStep === 2 && (
            <motion.div
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="rounded-lg border border-slate-200 dark:border-[#1e2638] p-4 space-y-2 text-sm"
            >
              <div className="flex justify-between">
                <span className="text-muted-foreground">Code:</span>
                <span className="font-mono font-semibold">
                  {mode === 'create' ? String(values.code ?? '') : initialChannel?.code}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Name:</span>
                <span>{String(values.name ?? '')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Channel Type:</span>
                <span>
                  {mode === 'create'
                    ? String(values.channelTypeCode ?? '')
                    : initialChannel?.channelTypeCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Default Currency:</span>
                <span>
                  {currencies.find(
                    (c) => c.id === Number(values.defaultCurrencyId)
                  )?.code ?? String(values.defaultCurrencyId)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Ownership:</span>
                <span>{values.isInternal ? 'Internal' : 'External'}</span>
              </div>
            </motion.div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-[#1e2638]">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                wizardStep > 0 ? setWizardStep(wizardStep - 1) : onCancel()
              }
            >
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              {wizardStep > 0 ? 'Previous' : 'Cancel'}
            </Button>

            {wizardStep < steps.length - 1 ? (
              <Button
                type="button"
                onClick={() => setWizardStep(wizardStep + 1)}
              >
                Next
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            ) : (
              <Button type="submit" disabled={isSubmitting}>
                <Check className="h-4 w-4 mr-1.5" />
                {isSubmitting
                  ? 'Saving...'
                  : mode === 'create'
                    ? 'Create Channel'
                    : 'Save Changes'}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
