import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { scanPriceListMinimumConflictsServerFn } from '@/modules/pricing/api/minimum-price.api'
import { updateSalesSettingsSectionServerFn } from '../../api/sales-settings.api'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function MinimumPricePoliciesTab({ hub }: { hub: SalesSettingsHubPayload }) {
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
      toast.success('Minimum selling price policies updated.')
      void qc.invalidateQueries({ queryKey: ['sales-settings-hub'] })
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to update policies'),
  })

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-primary" />
            Minimum Selling Price Enforcement ({hub.minimumSellingPricesCount} active floors)
          </CardTitle>
          <CardDescription>
            Configure how promotions, manual discounts, and unpriced floors interact with margin protection.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>When Minimum Price Is Not Set</Label>
              <Select
                value={missingMinPriceBehavior}
                onValueChange={(v: any) => setMissingMinPriceBehavior(v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALLOW">Allow Sale</SelectItem>
                  <SelectItem value="WARN">Allow with Warning</SelectItem>
                  <SelectItem value="BLOCK">Block Sale</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Promotion Below Floor Interaction</Label>
              <Select
                value={minPricePromoInteraction}
                onValueChange={(v: any) => setMinPricePromoInteraction(v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BLOCK_REQUIRE_APPROVAL">
                    Require Minimum Price Exception Approval
                  </SelectItem>
                  <SelectItem value="CAP_AT_MINIMUM">Cap Promo Discount at Floor</SelectItem>
                  <SelectItem value="EXCLUDE_PROMO">Exclude Ineligible Promotion</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Promotional Free Gifts Policy</Label>
              <Select
                value={freeItemMinPricePolicy}
                onValueChange={(v: any) => setFreeItemMinPricePolicy(v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EXEMPT_APPROVED_PROMO">Exempt Approved Gift Lines</SelectItem>
                  <SelectItem value="BLOCK_REQUIRE_APPROVAL">Enforce Floor / Approval</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <PermissionGate permission="sales.settings.minimum_price.manage">
            <div className="flex justify-end pt-2 border-t">
              <Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
                {mutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-1.5" />
                )}
                Save Minimum Price Policies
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
              Active Price List Items Below Minimum Floor ({conflicts.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs">
            {conflicts.slice(0, 10).map((c) => (
              <div key={c.priceListItemId} className="flex justify-between border-b py-1 last:border-b-0">
                <span>
                  {c.priceListCode} v{c.versionNumber} — Product #{c.productId}
                </span>
                <span className="font-mono text-destructive">
                  List {c.configuredUnitPrice} &lt; Floor {c.effectiveMinimumPrice}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
