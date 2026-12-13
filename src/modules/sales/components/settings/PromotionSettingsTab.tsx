import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ExternalLink, Loader2, Save, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { updatePromotionSettingsServerFn } from '@/modules/promotions/api/settings.api'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function PromotionSettingsTab({ hub }: { hub: SalesSettingsHubPayload }) {
  const { t } = useTranslation('sales')
  const qc = useQueryClient()
  const raw = hub.promotionSettings as any
  const [allowManualWithPromo, setAllowManualWithPromo] = useState(
    Boolean(raw?.allowManualDiscountWithPromo ?? false)
  )
  const [maxStackingDepth, setMaxStackingDepth] = useState(
    String(raw?.maxStackingDepth ?? 3)
  )
  const [couponRateLimit, setCouponRateLimit] = useState(
    String(raw?.couponValidationRateLimitPerMin ?? 30)
  )

  const mutation = useMutation({
    mutationFn: () =>
      updatePromotionSettingsServerFn({
        data: {
          companyId: hub.companyId,
          settings: {
            allowManualDiscountWithPromo: allowManualWithPromo,
            maxStackingDepth: Number(maxStackingDepth) || 3,
            couponValidationRateLimitPerMin: Number(couponRateLimit) || 30,
          },
        },
      }),
    onSuccess: () => {
      toast.success(t('settings.promotionsTab.toastUpdated'))
      void qc.invalidateQueries({ queryKey: ['sales-settings-hub'] })
    },
    onError: (err: any) =>
      toast.error(err?.message || t('settings.promotionsTab.toastError')),
  })

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            {t('settings.promotionsTab.title')}
          </CardTitle>
          <CardDescription>
            {t('settings.promotionsTab.description')}
          </CardDescription>
        </div>
        <Button size="sm" variant="outline" asChild>
          <Link to="/promotions">
            <ExternalLink className="h-3.5 w-3.5 me-1.5" />
            {t('settings.promotionsTab.openStudioButton')}
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <label className="flex items-center gap-2 text-sm cursor-pointer pb-2">
            <Checkbox
              checked={allowManualWithPromo}
              onCheckedChange={(v) => setAllowManualWithPromo(Boolean(v))}
            />
            <span>{t('settings.promotionsTab.allowManualWithPromos')}</span>
          </label>

          <div className="space-y-1.5">
            <Label>{t('settings.promotionsTab.maxStackableLabel')}</Label>
            <Input
              type="number"
              min="1"
              max="20"
              value={maxStackingDepth}
              onChange={(e) => setMaxStackingDepth(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>{t('settings.promotionsTab.couponRateLimitLabel')}</Label>
            <Input
              type="number"
              min="5"
              max="1000"
              value={couponRateLimit}
              onChange={(e) => setCouponRateLimit(e.target.value)}
            />
          </div>
        </div>

        <PermissionGate permission="sales.settings.promotions.manage">
          <div className="flex justify-end pt-2 border-t">
            <Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
              {mutation.isPending ? (
                <Loader2 className="h-4 w-4 me-1.5 animate-spin" />
              ) : (
                <Save className="h-4 w-4 me-1.5" />
              )}
              {t('settings.promotionsTab.saveButton')}
            </Button>
          </div>
        </PermissionGate>
      </CardContent>
    </Card>
  )
}
