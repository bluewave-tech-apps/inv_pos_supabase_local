/**
 * Minimum Selling Price Rules Management Card (Product & Variant Level)
 * Feature: 022-sales-pricing-channels (US4: T049, T050)
 */

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Loader2, Plus, ShieldAlert, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  deactivateMinimumSellingPriceServerFn,
  listMinimumSellingPricesServerFn,
  scanPriceListMinimumConflictsServerFn,
  upsertMinimumSellingPriceServerFn,
} from '../api/minimum-price.api'
import { getCustomerPricingLookupsServerFn } from '../api/customer-pricing.api'

interface MinimumSellingPriceCardProps {
  productId: string
  productVariantId?: string | null
  defaultUomId?: string
  defaultCurrencyId?: number
  compact?: boolean
}

export function MinimumSellingPriceCard({
  productId,
  productVariantId = null,
  defaultUomId,
  defaultCurrencyId,
  compact = false,
}: MinimumSellingPriceCardProps) {
  const { t } = useTranslation('pricing')
  const queryClient = useQueryClient()
  const [salesChannelId, setSalesChannelId] = useState<string>('ALL')
  const [unitOfMeasureId, setUnitOfMeasureId] = useState<string>(defaultUomId ?? '')
  const [currencyId, setCurrencyId] = useState<string>(
    defaultCurrencyId ? String(defaultCurrencyId) : ''
  )
  const [minSellingPrice, setMinSellingPrice] = useState('')
  const [allowVariantOverride, setAllowVariantOverride] = useState(true)
  const [requiresApprovalBelow, setRequiresApprovalBelow] = useState(true)
  const [effectiveFrom, setEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10))
  const [effectiveTo, setEffectiveTo] = useState('')

  const { data: rules = [], isLoading } = useQuery({
    queryKey: ['minimum-selling-prices', productId, productVariantId],
    queryFn: () =>
      listMinimumSellingPricesServerFn({
        data: {
          productId,
          productVariantId: productVariantId ?? undefined,
        },
      }),
    enabled: Boolean(productId),
  })

  const { data: lookups } = useQuery({
    queryKey: ['customer-pricing-lookups'],
    queryFn: () => getCustomerPricingLookupsServerFn(),
  })

  const { data: conflicts = [] } = useQuery({
    queryKey: ['minimum-selling-price-conflicts', productId],
    queryFn: () => scanPriceListMinimumConflictsServerFn({ data: {} }),
    select: (rows) =>
      rows.filter(
        (r) =>
          r.productId === productId &&
          (!productVariantId || !r.productVariantId || r.productVariantId === productVariantId)
      ),
  })

  const effectiveUomId = unitOfMeasureId || defaultUomId || lookups?.uoms?.[0]?.id || '1'
  const effectiveCurrencyId = String(
    currencyId ||
      (defaultCurrencyId ? String(defaultCurrencyId) : undefined) ||
      lookups?.currencies?.[0]?.id ||
      '1'
  )

  const upsertMutation = useMutation({
    mutationFn: () =>
      upsertMinimumSellingPriceServerFn({
        data: {
          productId,
          productVariantId: productVariantId || null,
          salesChannelId: salesChannelId === 'ALL' ? null : salesChannelId,
          unitOfMeasureId: effectiveUomId,
          currencyId: Number(effectiveCurrencyId),
          minSellingPrice,
          allowVariantOverride: productVariantId ? true : allowVariantOverride,
          requiresApprovalBelow,
          effectiveFrom: new Date(`${effectiveFrom}T00:00:00.000Z`).toISOString(),
          effectiveTo: effectiveTo
            ? new Date(`${effectiveTo}T23:59:59.999Z`).toISOString()
            : null,
          isActive: true,
        },
      }),
    onSuccess: () => {
      toast.success(t('minimumPriceUi.toastSaved'))
      setMinSellingPrice('')
      void queryClient.invalidateQueries({
        queryKey: ['minimum-selling-prices', productId, productVariantId],
      })
      void queryClient.invalidateQueries({ queryKey: ['minimum-selling-price-conflicts'] })
    },
    onError: (err: any) => {
      toast.error(err?.message || t('minimumPriceUi.errSaveFailed'))
    },
  })

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => deactivateMinimumSellingPriceServerFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t('minimumPriceUi.toastDeactivated'))
      void queryClient.invalidateQueries({
        queryKey: ['minimum-selling-prices', productId, productVariantId],
      })
      void queryClient.invalidateQueries({ queryKey: ['minimum-selling-price-conflicts'] })
    },
    onError: (err: any) => {
      toast.error(err?.message || t('minimumPriceUi.errDeactivateFailed'))
    },
  })

  return (
    <Card className={compact ? 'border bg-muted/10' : 'p-6 space-y-4'}>
      <CardHeader className={compact ? 'p-3 pb-2' : 'p-0 pb-2'}>
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-primary" />
          {productVariantId ? t('minimumPriceUi.variantTitle') : t('minimumPrice.title')}
        </CardTitle>
        <CardDescription className="text-xs">
          {t('minimumPriceUi.description')}
        </CardDescription>
      </CardHeader>

      <CardContent className={compact ? 'p-3 pt-1 space-y-3' : 'p-0 space-y-4'}>
        {conflicts.length > 0 && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <p className="font-semibold">
                {t(
                  conflicts.length === 1
                    ? 'minimumPriceUi.conflictsTitleOne'
                    : 'minimumPriceUi.conflictsTitleOther',
                  { count: conflicts.length }
                )}
              </p>
              <ul className="mt-1 space-y-0.5 list-disc list-inside text-[11px]">
                {conflicts.slice(0, 3).map((c) => (
                  <li key={c.priceListItemId}>
                    {t('minimumPriceUi.conflictItemLine', {
                      code: c.priceListCode,
                      version: c.versionNumber,
                      listPrice: c.configuredUnitPrice,
                      minPrice: c.effectiveMinimumPrice,
                      shortfall: c.shortfallAmount,
                    })}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <PermissionGate permission="sales.pricing.minimum_price.manage">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end border rounded-md p-3 bg-background/60">
            <div className="space-y-1">
              <Label className="text-[11px]">{t('minimumPriceUi.salesChannelLabel')}</Label>
              <Select value={salesChannelId} onValueChange={setSalesChannelId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('minimumPriceUi.globalChannelsOption')}</SelectItem>
                  {(lookups?.channels ?? []).map((ch) => (
                    <SelectItem key={ch.id} value={ch.id}>
                      {ch.code} — {ch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">{t('minimumPriceUi.uomLabel')}</Label>
              <Select value={effectiveUomId} onValueChange={setUnitOfMeasureId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(lookups?.uoms ?? []).map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.code} — {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">{t('minimumPriceUi.currencyLabel')}</Label>
              <Select value={effectiveCurrencyId} onValueChange={setCurrencyId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(lookups?.currencies ?? []).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">{t('minimumPriceUi.minSellingPriceLabel')}</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder={t('minimumPriceUi.minPricePlaceholder')}
                value={minSellingPrice}
                onChange={(e) => setMinSellingPrice(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">{t('minimumPriceUi.effectiveFromLabel')}</Label>
              <Input
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">{t('minimumPriceUi.effectiveToOptionalLabel')}</Label>
              <Input
                type="date"
                value={effectiveTo}
                onChange={(e) => setEffectiveTo(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="flex flex-col gap-1.5 text-xs">
              {!productVariantId && (
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={allowVariantOverride}
                    onCheckedChange={(v) => setAllowVariantOverride(Boolean(v))}
                  />
                  <span>{t('minimumPriceUi.allowVariantOverride')}</span>
                </label>
              )}
              <label className="flex items-center gap-1.5 cursor-pointer">
                <Checkbox
                  checked={requiresApprovalBelow}
                  onCheckedChange={(v) => setRequiresApprovalBelow(Boolean(v))}
                />
                <span>{t('minimumPriceUi.approvalBelowFloor')}</span>
              </label>
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs w-full sm:w-auto"
                disabled={!minSellingPrice || Number(minSellingPrice) < 0 || upsertMutation.isPending}
                onClick={() => upsertMutation.mutate()}
              >
                {upsertMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 me-1 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5 me-1" />
                )}
                {t('minimumPriceUi.saveFloorBtn')}
              </Button>
            </div>
          </div>
        </PermissionGate>

        {isLoading ? (
          <div className="text-xs text-muted-foreground py-2 flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t('minimumPriceUi.loading')}
          </div>
        ) : rules.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('minimumPriceUi.empty')}</p>
        ) : (
          <div className="space-y-1.5">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs bg-background"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold">
                    {rule.minSellingPrice} {rule.currencyCode || `#${rule.currencyId}`}
                  </span>
                  <span className="text-muted-foreground">
                    / {rule.unitOfMeasureCode || `UOM #${rule.unitOfMeasureId}`}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {rule.salesChannelCode
                      ? t('minimumPriceUi.channelPrefix', { code: rule.salesChannelCode })
                      : t('minimumPriceUi.globalBadge')}
                  </Badge>
                  <Badge variant={rule.requiresApprovalBelow ? 'secondary' : 'destructive'} className="text-[10px]">
                    {rule.requiresApprovalBelow
                      ? t('minimumPriceUi.approvalExceptionBadge')
                      : t('minimumPriceUi.hardBlockBadge')}
                  </Badge>
                </div>
                <PermissionGate permission="sales.pricing.minimum_price.manage">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    disabled={deactivateMutation.isPending}
                    onClick={() => deactivateMutation.mutate(rule.id)}
                    title={t('minimumPriceUi.deactivateTooltip')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </PermissionGate>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
