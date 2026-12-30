import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Loader2, Save, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatLocaleNumber } from '@/lib/i18n/format'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { scanPriceListMinimumConflictsServerFn } from '@/modules/pricing/api/minimum-price.api'
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n'
import { updateSalesSettingsSectionServerFn } from '../../api/sales-settings.api'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function MinimumPricePoliciesTab({ hub }: { hub: SalesSettingsHubPayload }) {
  const { t, i18n } = useTranslation('sales')
  const qc = useQueryClient()
  const ps = hub.pricingSettings
  const [missingMinPriceBehavior, setMissingMinPriceBehavior] = useState(ps.missingMinPriceBehavior)
  const [minPricePromoInteraction, setMinPricePromoInteraction] = useState(
    ps.minPricePromoInteraction
  )
  const [freeItemMinPricePolicy, setFreeItemMinPricePolicy] = useState(ps.freeItemMinPricePolicy)

  const { data: conflicts = [] } = useQuery({
    queryKey: ['minimum-selling-price-conflicts', 'all'],
    queryFn: () => scanPriceListMinimumConflictsServerFn({ data: {} }),
  })

  const mutation = useMutation({
    mutationFn: () =>
      updateSalesSettingsSectionServerFn({
        data: {
          section: 'MINIMUM_PRICE',
          settings: {
            missingMinPriceBehavior: missingMinPriceBehavior as any,
            minPricePromoInteraction: minPricePromoInteraction as any,
            freeItemMinPricePolicy: freeItemMinPricePolicy as any,
          },
        },
      }),
    onSuccess: () => {
      toast.success(t('settings.minPriceTab.toastUpdated'))
      void qc.invalidateQueries({ queryKey: ['sales-settings-hub'] })
    },
    onError: (err: any) => toast.error(err?.message || t('settings.minPriceTab.toastError')),
  })

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-primary" />
            {t('settings.minPriceTab.title', { count: hub.minimumSellingPricesCount })}
          </CardTitle>
          <CardDescription>
            {t('settings.minPriceTab.description')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>{t('settings.minPriceTab.missingFloorLabel')}</Label>
              <Select
                value={missingMinPriceBehavior}
                onValueChange={(v: any) => setMissingMinPriceBehavior(v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALLOW">
                    {translateSalesEnum(t, 'missingMinPriceBehavior', 'ALLOW')}
                  </SelectItem>
                  <SelectItem value="WARN">
                    {translateSalesEnum(t, 'missingMinPriceBehavior', 'WARN')}
                  </SelectItem>
                  <SelectItem value="BLOCK">
                    {translateSalesEnum(t, 'missingMinPriceBehavior', 'BLOCK')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t('settings.minPriceTab.promoInteractionLabel')}</Label>
              <Select
                value={minPricePromoInteraction}
                onValueChange={(v: any) => setMinPricePromoInteraction(v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BLOCK_REQUIRE_APPROVAL">
                    {translateSalesEnum(t, 'minPricePromoInteraction', 'BLOCK_REQUIRE_APPROVAL')}
                  </SelectItem>
                  <SelectItem value="CAP_AT_MINIMUM">
                    {translateSalesEnum(t, 'minPricePromoInteraction', 'CAP_AT_MINIMUM')}
                  </SelectItem>
                  <SelectItem value="EXCLUDE_PROMO">
                    {translateSalesEnum(t, 'minPricePromoInteraction', 'EXCLUDE_PROMO')}
                  </SelectItem>
                  <SelectItem value="ALLOW_BELOW_MIN_WITH_PROMO">
                    {translateSalesEnum(t, 'minPricePromoInteraction', 'ALLOW_BELOW_MIN_WITH_PROMO')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t('settings.minPriceTab.freeGiftsLabel')}</Label>
              <Select
                value={freeItemMinPricePolicy}
                onValueChange={(v: any) => setFreeItemMinPricePolicy(v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EXEMPT_APPROVED_PROMO">
                    {translateSalesEnum(t, 'freeItemMinPricePolicy', 'EXEMPT_APPROVED_PROMO')}
                  </SelectItem>
                  <SelectItem value="BLOCK_REQUIRE_APPROVAL">
                    {translateSalesEnum(t, 'freeItemMinPricePolicy', 'BLOCK_REQUIRE_APPROVAL')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <PermissionGate permission="sales.settings.minimum_price.manage">
            <div className="flex justify-end pt-2 border-t">
              <Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
                {mutation.isPending ? (
                  <Loader2 className="h-4 w-4 me-1.5 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 me-1.5" />
                )}
                {t('settings.minPriceTab.saveButton')}
              </Button>
            </div>
          </PermissionGate>
        </CardContent>
      </Card>

      {conflicts.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              {t('settings.minPriceTab.conflictsHeading', { count: conflicts.length })}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs">
            {conflicts.slice(0, 10).map((c) => (
              <div key={c.priceListItemId} className="flex justify-between border-b py-1 last:border-b-0">
                <span>
                  {t('settings.minPriceTab.conflictItemLabel', {
                    code: c.priceListCode,
                    version: c.versionNumber,
                    productId: c.productId,
                  })}
                </span>
                <span className="font-mono text-destructive">
                  {t('settings.minPriceTab.conflictValues', {
                    listPrice: formatLocaleNumber(c.configuredUnitPrice, i18n.language, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }),
                    floorPrice: formatLocaleNumber(c.effectiveMinimumPrice, i18n.language, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }),
                  })}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
