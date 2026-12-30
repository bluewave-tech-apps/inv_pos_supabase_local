import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Loader2, Save, Sliders } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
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
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n'
import { updateSalesSettingsSectionServerFn } from '../../api/sales-settings.api'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function GeneralSettingsTab({ hub }: { hub: SalesSettingsHubPayload }) {
  const { t } = useTranslation('sales')
  const qc = useQueryClient()
  const ps = hub.pricingSettings
  const [defaultRecalculationPolicy, setDefaultRecalculationPolicy] = useState(
    ps.defaultRecalculationPolicy
  )
  const [missingPriceBehavior, setMissingPriceBehavior] = useState(ps.missingPriceBehavior)
  const [defaultPriceListId, setDefaultPriceListId] = useState(ps.defaultPriceListId ?? 'NONE')
  const [variantFallbackToProduct, setVariantFallbackToProduct] = useState(
    ps.variantFallbackToProduct
  )
  const [requireCustomerChangeConfirmation, setRequireCustomerChangeConfirmation] = useState(
    ps.requireCustomerChangeConfirmation
  )
  const [allowZeroPrice, setAllowZeroPrice] = useState(ps.allowZeroPrice)

  const mutation = useMutation({
    mutationFn: () =>
      updateSalesSettingsSectionServerFn({
        data: {
          section: 'GENERAL',
          settings: {
            defaultRecalculationPolicy: defaultRecalculationPolicy as any,
            missingPriceBehavior: missingPriceBehavior as any,
            defaultPriceListId: defaultPriceListId === 'NONE' ? null : defaultPriceListId,
            variantFallbackToProduct,
            requireCustomerChangeConfirmation,
            allowZeroPrice,
          },
        },
      }),
    onSuccess: () => {
      toast.success(t('settings.generalTab.toastSaved'))
      void qc.invalidateQueries({ queryKey: ['sales-settings-hub'] })
    },
    onError: (err: any) => toast.error(err?.message || t('settings.generalTab.toastError')),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Sliders className="h-4 w-4 text-primary" />
          {t('settings.generalTab.title')}
        </CardTitle>
        <CardDescription>
          {t('settings.generalTab.description')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label>{t('settings.generalTab.recalcLabel')}</Label>
            <Select
              value={defaultRecalculationPolicy}
              onValueChange={(v) => setDefaultRecalculationPolicy(v as any)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="AUTO_RECALCULATE">
                  {translateSalesEnum(t, 'recalculationPolicy', 'AUTO_RECALCULATE')}
                </SelectItem>
                <SelectItem value="PROMPT_ON_OVERRIDE">
                  {translateSalesEnum(t, 'recalculationPolicy', 'PROMPT_ON_OVERRIDE')}
                </SelectItem>
                <SelectItem value="MANUAL_ONLY">
                  {translateSalesEnum(t, 'recalculationPolicy', 'MANUAL_ONLY')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>{t('settings.generalTab.missingPriceLabel')}</Label>
            <Select value={missingPriceBehavior} onValueChange={setMissingPriceBehavior}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BLOCK_SALE">
                  {translateSalesEnum(t, 'missingPriceBehavior', 'BLOCK_SALE')}
                </SelectItem>
                <SelectItem value="FALLBACK_TO_DEFAULT">
                  {translateSalesEnum(t, 'missingPriceBehavior', 'FALLBACK_TO_DEFAULT')}
                </SelectItem>
                <SelectItem value="ALLOW_MANUAL_PRICE">
                  {translateSalesEnum(t, 'missingPriceBehavior', 'ALLOW_MANUAL_PRICE')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>{t('settings.generalTab.defaultPriceListLabel')}</Label>
            <Select value={defaultPriceListId} onValueChange={setDefaultPriceListId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">{t('settings.generalTab.noneOption')}</SelectItem>
                {hub.priceLists.map((pl) => (
                  <SelectItem key={pl.id} value={pl.id}>
                    {pl.code} — {pl.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={variantFallbackToProduct}
              onCheckedChange={(v) => setVariantFallbackToProduct(Boolean(v))}
            />
            <span>{t('settings.generalTab.variantFallback')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={requireCustomerChangeConfirmation}
              onCheckedChange={(v) => setRequireCustomerChangeConfirmation(Boolean(v))}
            />
            <span>{t('settings.generalTab.confirmBeforeReprice')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={allowZeroPrice}
              onCheckedChange={(v) => setAllowZeroPrice(Boolean(v))}
            />
            <span>{t('settings.generalTab.allowZeroPrice')}</span>
          </label>
        </div>

        <PermissionGate permission="sales.settings.general.manage">
          <div className="flex justify-end pt-2 border-t">
            <Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
              {mutation.isPending ? (
                <Loader2 className="h-4 w-4 me-1.5 animate-spin" />
              ) : (
                <Save className="h-4 w-4 me-1.5" />
              )}
              {t('settings.generalTab.saveButton')}
            </Button>
          </div>
        </PermissionGate>
      </CardContent>
    </Card>
  )
}
