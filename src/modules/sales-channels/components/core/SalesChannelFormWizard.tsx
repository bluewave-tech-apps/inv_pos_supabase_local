import React, { useEffect, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgePercent,
  Check,
  CheckCircle2,
  Info,
  Store,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  CreateSalesChannelContractSchema,
  UpdateSalesChannelContractSchema,
} from '../../schemas/sales-channels-core.schema'
import { useSalesChannelsStore } from '../../stores/sales-channels.store'
import {
  getLocalizedChannelName,
  translateChannelEnum,
  translateChannelValidationError,
} from '../../utils/sales-channels-i18n'
import type {
  CompanyActivePriceListDto,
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
  activePriceLists?: CompanyActivePriceListDto[]
  isSubmitting: boolean
  errorMessage?: string | null
  onSubmit: (values: Record<string, unknown>) => Promise<void>
  onCancel: () => void
}

const SKIP_PRICE_LIST_VALUE = '__NONE__'

export function SalesChannelFormWizard({
  mode,
  initialChannel,
  channelTypes,
  currencies,
  activePriceLists = [],
  isSubmitting,
  errorMessage,
  onSubmit,
  onCancel,
}: SalesChannelFormWizardProps) {
  const { t, i18n } = useTranslation('sales-channels')
  const { hasPermission } = useAuthorization()
  const { wizardStep, setWizardStep } = useSalesChannelsStore()

  const canAssignPriceList = hasPermission('sales_channels.pricing.assign')
  const canViewPriceLists = hasPermission('products.price_list.view')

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
            defaultPriceListId: null as string | null,
          },
  })

  useEffect(() => {
    setWizardStep(0)
    return () => setWizardStep(0)
  }, [setWizardStep])

  const values = form.watch()
  const steps =
    mode === 'create'
      ? [
          t('wizard.stepIdentity', { defaultValue: 'Identity' }),
          t('wizard.stepClassification', { defaultValue: 'Classification & Currency' }),
          t('wizard.stepPricing', { defaultValue: 'Default Pricing' }),
          t('wizard.stepReview', { defaultValue: 'Review & Save' }),
        ]
      : [
          t('wizard.stepIdentity', { defaultValue: 'Identity' }),
          t('wizard.stepClassification', { defaultValue: 'Classification & Currency' }),
          t('wizard.stepReview', { defaultValue: 'Review & Save' }),
        ]

  const currentStep = Math.min(wizardStep, steps.length - 1)
  const reviewStepIndex = steps.length - 1

  const selectedCurrency = useMemo(
    () => currencies.find((c) => c.id === Number(values.defaultCurrencyId)) ?? null,
    [currencies, values.defaultCurrencyId]
  )

  const selectedPriceList = useMemo(
    () =>
      values.defaultPriceListId
        ? activePriceLists.find((pl) => pl.id === String(values.defaultPriceListId)) ?? null
        : null,
    [activePriceLists, values.defaultPriceListId]
  )

  const matchingActivePriceListsCount = useMemo(
    () =>
      activePriceLists.filter(
        (pl) => pl.currencyId !== null && pl.currencyId === Number(values.defaultCurrencyId)
      ).length,
    [activePriceLists, values.defaultCurrencyId]
  )

  const handleChannelTypeSelect = (code: string) => {
    form.setValue('channelTypeCode', code, { shouldValidate: true })
    const ct = channelTypes.find((c) => c.code === code)
    if (ct) {
      form.setValue('isInternal', ct.defaultIsInternal)
    }
  }

  const handleCurrencyChange = (currencyIdStr: string) => {
    const nextCurrencyId = Number(currencyIdStr)
    form.setValue('defaultCurrencyId', nextCurrencyId, { shouldValidate: true })

    if (mode === 'create' && values.defaultPriceListId) {
      const currentPl = activePriceLists.find(
        (pl) => pl.id === String(values.defaultPriceListId)
      )
      if (currentPl && currentPl.currencyId !== nextCurrencyId) {
        form.setValue('defaultPriceListId', null)
      }
    }
  }

  const handleNextStep = async () => {
    if (currentStep === 0) {
      const fields =
        mode === 'create'
          ? (['code', 'name', 'nameAr', 'description'] as const)
          : (['name', 'nameAr', 'description'] as const)
      const valid = await form.trigger(fields as never)
      if (!valid) return
    } else if (currentStep === 1) {
      const fields =
        mode === 'create'
          ? (['channelTypeCode', 'defaultCurrencyId', 'status'] as const)
          : (['defaultCurrencyId'] as const)
      const valid = await form.trigger(fields as never)
      if (!valid) return
    }
    setWizardStep(Math.min(currentStep + 1, steps.length - 1))
  }

  return (
    <Card className="max-w-3xl mx-auto shadow-sm">
      <CardHeader className="border-b border-border space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Store className="h-5 w-5 text-amber-500" />
            {mode === 'create'
              ? t('wizard.createTitle', { defaultValue: 'Register Sales Channel' })
              : t('wizard.editTitle', { defaultValue: 'Edit Sales Channel' })}
          </CardTitle>
          <span className="text-xs text-muted-foreground">
            {t('core.wizard.stepOf', { current: currentStep + 1, total: steps.length })}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {steps.map((label, idx) => {
            const isCurrent = idx === currentStep
            const isCompleted = idx < currentStep
            return (
              <button
                key={label}
                type="button"
                disabled={idx > currentStep}
                onClick={() => idx <= currentStep && setWizardStep(idx)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-start transition-colors ${
                  isCurrent
                    ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-medium'
                    : isCompleted
                      ? 'border-emerald-300/70 bg-emerald-50/60 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300 cursor-pointer hover:bg-emerald-100/60'
                      : 'border-border text-muted-foreground opacity-70 cursor-not-allowed'
                }`}
              >
                <span className="shrink-0">
                  {isCompleted ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <span className="font-mono">{idx + 1}.</span>
                  )}
                </span>
                <span className="truncate">{label}</span>
              </button>
            )
          })}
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
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {currentStep === 0 && (
            <motion.div
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-4"
            >
              {mode === 'create' && (
                <div className="space-y-1.5">
                  <Label htmlFor="channel-code">{t('core.wizard.codeLabel')}</Label>
                  <Input
                    id="channel-code"
                    placeholder={t('core.wizard.placeholders.code')}
                    className="font-mono"
                    {...form.register('code', {
                      setValueAs: (v: string) => (v ? v.toUpperCase().trim() : v),
                    })}
                  />
                  {form.formState.errors.code && (
                    <p className="text-xs text-destructive">
                      {translateChannelValidationError(
                        t,
                        String(form.formState.errors.code.message),
                      )}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="channel-name">{t('core.wizard.nameEnLabel')}</Label>
                  <Input
                    id="channel-name"
                    placeholder={t('core.wizard.placeholders.nameEn')}
                    {...form.register('name')}
                  />
                  {form.formState.errors.name && (
                    <p className="text-xs text-destructive">
                      {translateChannelValidationError(
                        t,
                        String(form.formState.errors.name.message),
                      )}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="channel-name-ar">{t('core.wizard.nameArLabel')}</Label>
                  <Input
                    id="channel-name-ar"
                    dir="rtl"
                    placeholder={t('core.wizard.placeholders.nameAr')}
                    {...form.register('nameAr')}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="channel-desc">{t('core.wizard.descriptionLabel')}</Label>
                <Textarea
                  id="channel-desc"
                  rows={3}
                  placeholder={t('core.wizard.descriptionPlaceholder')}
                  {...form.register('description')}
                />
              </div>
            </motion.div>
          )}

          {currentStep === 1 && (
            <motion.div
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-4"
            >
              {mode === 'create' && (
                <div className="space-y-1.5">
                  <Label htmlFor="channel-type">{t('fields.channelType')}</Label>
                  <Select
                    value={String(values.channelTypeCode ?? '')}
                    onValueChange={handleChannelTypeSelect}
                  >
                    <SelectTrigger id="channel-type">
                      <SelectValue placeholder={t('core.wizard.selectChannelTypePlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {channelTypes.map((ct) => (
                        <SelectItem key={ct.id} value={ct.code}>
                          {getLocalizedChannelName(ct, i18n.language)} ({ct.code})
                          {ct.isSystem ? '' : ` • ${t('core.typesModal.customBadge')}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="channel-currency">
                  {t('core.wizard.defaultCurrencyLabel')}
                </Label>
                <Select
                  value={String(values.defaultCurrencyId ?? baseCurrencyId)}
                  onValueChange={handleCurrencyChange}
                >
                  <SelectTrigger id="channel-currency">
                    <SelectValue placeholder={t('core.wizard.selectCurrencyPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    {currencies.map((cur) => (
                      <SelectItem key={cur.id} value={String(cur.id)}>
                        {cur.code} — {cur.name}
                        {cur.symbol ? ` (${cur.symbol})` : ''}
                        {cur.isBase ? ` • ${t('core.wizard.baseCurrencyTag')}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <div className="text-sm font-medium">{t('core.wizard.internalTitle')}</div>
                  <div className="text-xs text-muted-foreground">
                    {t('core.wizard.internalDescription')}
                  </div>
                </div>
                <Switch
                  checked={Boolean(values.isInternal)}
                  onCheckedChange={(checked) => form.setValue('isInternal', checked)}
                />
              </div>

              {mode === 'create' && (
                <div className="space-y-1.5">
                  <Label htmlFor="initial-status">
                    {t('core.wizard.initialStatusLabel')}
                  </Label>
                  <Select
                    value={String(values.status ?? 'DRAFT')}
                    onValueChange={(val) =>
                      form.setValue('status', val as 'DRAFT' | 'ACTIVE')
                    }
                  >
                    <SelectTrigger id="initial-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DRAFT">
                        {t('core.wizard.statusDraftOption')}
                      </SelectItem>
                      <SelectItem value="ACTIVE">
                        {t('core.wizard.statusActiveOption')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </motion.div>
          )}

          {mode === 'create' && currentStep === 2 && (
            <motion.div
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-4"
            >
              <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-xs flex items-start gap-2.5">
                <BadgePercent className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-medium text-foreground">
                    {t('wizard.defaultPriceListTitle', {
                      defaultValue: 'Default Channel Price List (Optional)',
                    })}
                  </div>
                  <p className="text-muted-foreground leading-relaxed">
                    {t('wizard.activeOnlyHint', {
                      defaultValue:
                        'Only ACTIVE, non-archived master price lists are shown here. Lists must match the selected settlement currency',
                    })}{' '}
                    ({selectedCurrency?.code ?? '—'}).{' '}
                    {t('wizard.configureLaterHint', {
                      defaultValue:
                        'You can skip this step or attach additional priority-ordered price lists later in the channel Pricing tab.',
                    })}
                  </p>
                </div>
              </div>

              {!canAssignPriceList ? (
                <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <Info className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    {t('core.wizard.noPriceListPermission', {
                      permission: 'sales_channels.pricing.assign',
                    })}
                  </span>
                </div>
              ) : activePriceLists.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-5 text-center space-y-2 text-xs">
                  <p className="text-muted-foreground">
                    {t('wizard.noActivePriceLists', {
                      defaultValue:
                        'No active master price lists are currently available for assignment.',
                    })}
                  </p>
                  {canViewPriceLists && (
                    <Link
                      to="/products/price-lists"
                      className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:underline font-medium"
                    >
                      <span>{t('core.wizard.openPriceListsGovernance')}</span>
                      <span aria-hidden="true" className="inline-block rtl:rotate-180">
                        →
                      </span>
                    </Link>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="channel-default-price-list">
                        {t('core.wizard.selectPriceListLabel')}
                      </Label>
                      <span className="text-[11px] text-muted-foreground">
                        {t('core.wizard.priceListCompatibilityCount', {
                          matching: matchingActivePriceListsCount,
                          total: activePriceLists.length,
                        })}
                      </span>
                    </div>

                    <Select
                      value={
                        values.defaultPriceListId
                          ? String(values.defaultPriceListId)
                          : SKIP_PRICE_LIST_VALUE
                      }
                      onValueChange={(val) =>
                        form.setValue(
                          'defaultPriceListId',
                          val === SKIP_PRICE_LIST_VALUE ? null : val
                        )
                      }
                    >
                      <SelectTrigger id="channel-default-price-list">
                        <SelectValue placeholder={t('core.wizard.selectPriceListPlaceholder')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SKIP_PRICE_LIST_VALUE}>
                          {t('core.wizard.skipPriceListOption')}
                        </SelectItem>
                        {activePriceLists.map((pl) => {
                          const currencyMatches =
                            pl.currencyId !== null &&
                            pl.currencyId === Number(values.defaultCurrencyId)
                          return (
                            <SelectItem
                              key={pl.id}
                              value={pl.id}
                              disabled={!currencyMatches}
                            >
                              {pl.code} — {pl.name} ({pl.currencyCode ?? t('core.labels.na')})
                              {!currencyMatches
                                ? ` • ${t('core.wizard.currencyMismatchTag')}`
                                : ''}
                              {currencyMatches && !pl.hasPublishedVersion
                                ? ` • ${t('core.wizard.draftOnlyTag')}`
                                : ''}
                            </SelectItem>
                          )
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  {selectedPriceList && (
                    <div className="rounded-lg border border-border p-3.5 space-y-2 text-xs bg-card">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="font-semibold text-foreground flex items-center gap-2">
                          <span>{selectedPriceList.name}</span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {selectedPriceList.code}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="secondary" className="text-[10px]">
                            {translateChannelEnum(t, 'priceListTypes', selectedPriceList.type)}
                          </Badge>
                          <Badge className="bg-emerald-600 text-white text-[10px]">
                            {t('statuses.ACTIVE')}
                          </Badge>
                          {selectedPriceList.hasPublishedVersion ? (
                            <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                              {t('core.wizard.publishedVersionBadge', {
                                version: selectedPriceList.publishedVersionNumber,
                              })}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] border-amber-500/50 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                              {t('core.wizard.draftOnlyTag')}
                            </Badge>
                          )}
                        </div>
                      </div>

                      {!selectedPriceList.hasPublishedVersion && (
                        <div className="rounded-md border border-amber-300/70 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 px-2.5 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>
                            {t('wizard.draftPriceListWarning', {
                              defaultValue:
                                'No published version exists yet on this price list. It will be attached as default (Priority 100), and you should publish a version before taking live orders.',
                            })}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}

          {currentStep === reviewStepIndex && (
            <motion.div
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="rounded-lg border border-border p-4 space-y-2.5 text-sm"
            >
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('core.wizard.review.code')}</span>
                <span className="font-mono font-semibold">
                  {mode === 'create' ? String(values.code ?? '') : initialChannel?.code}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('core.wizard.review.name')}</span>
                <span>{String(values.name ?? '')}</span>
              </div>
              {values.nameAr && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('core.wizard.review.nameAr')}</span>
                  <span dir="rtl">{String(values.nameAr)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('core.wizard.review.channelType')}</span>
                <span>
                  {(() => {
                    const typeCode =
                      mode === 'create'
                        ? String(values.channelTypeCode ?? '')
                        : (initialChannel?.channelTypeCode ?? '')
                    const matchedType = channelTypes.find((ct) => ct.code === typeCode)
                    return matchedType
                      ? `${getLocalizedChannelName(matchedType, i18n.language)} (${matchedType.code})`
                      : typeCode
                  })()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('core.wizard.review.defaultCurrency')}</span>
                <span className="font-mono">
                  {selectedCurrency?.code ?? String(values.defaultCurrencyId)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('core.wizard.review.ownership')}</span>
                <span>
                  {values.isInternal ? t('core.labels.internal') : t('core.labels.external')}
                </span>
              </div>
              {mode === 'create' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t('core.wizard.review.initialStatus')}</span>
                    <Badge variant="outline">
                      {t(`statuses.${String(values.status ?? 'DRAFT')}`, {
                        defaultValue: String(values.status ?? 'DRAFT'),
                      })}
                    </Badge>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-border">
                    <span className="text-muted-foreground">{t('core.wizard.review.defaultPriceList')}</span>
                    {selectedPriceList ? (
                      <span className="font-medium text-xs flex items-center gap-1.5">
                        <span className="font-mono text-amber-600 dark:text-amber-400">
                          {selectedPriceList.code}
                        </span>
                        <span>— {selectedPriceList.name}</span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground italic">
                        {t('core.wizard.review.noPriceList')}
                      </span>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                currentStep > 0 ? setWizardStep(currentStep - 1) : onCancel()
              }
            >
              <ArrowLeft className="h-4 w-4 me-1.5 rtl:rotate-180" />
              {currentStep > 0 ? t('core.actions.previous') : t('core.actions.cancel')}
            </Button>

            {currentStep < steps.length - 1 ? (
              <Button type="button" onClick={handleNextStep}>
                {t('core.actions.next')}
                <ArrowRight className="h-4 w-4 ms-1.5 rtl:rotate-180" />
              </Button>
            ) : (
              <Button type="submit" disabled={isSubmitting}>
                <Check className="h-4 w-4 me-1.5" />
                {isSubmitting
                  ? t('core.actions.saving')
                  : mode === 'create'
                    ? t('core.wizard.createButton')
                    : t('core.wizard.saveChangesButton')}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
