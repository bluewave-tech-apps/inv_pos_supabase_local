import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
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
      toast.success('Promotion engine settings updated.')
      void qc.invalidateQueries({ queryKey: ['sales-settings-hub'] })
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to update promotion settings'),
  })

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Channel Promotions &amp; Coupon Governance
          </CardTitle>
          <CardDescription>
            Control automatic promotion evaluation, stacking limits, and coupon brute-force rate limits.
          </CardDescription>
        </div>
        <Button size="sm" variant="outline" asChild>
          <Link to="/promotions">
            <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
            Open Promotions Studio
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
            <span>Allow Manual Discounts Alongside Promotions</span>
          </label>

          <div className="space-y-1.5">
            <Label>Max Stackable Promotions</Label>
            <Input
              type="number"
              min="1"
              max="20"
              value={maxStackingDepth}
              onChange={(e) => setMaxStackingDepth(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Coupon Validation Rate Limit / Min</Label>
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
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-1.5" />
              )}
              Save Promotion Settings
            </Button>
          </div>
        </PermissionGate>
      </CardContent>
    </Card>
  )
}
