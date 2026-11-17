/**
 * Pricing Settings Screen Route
 * Feature: 012-price-list-engine (T092)
 * @module routes/products/price-lists/settings
 */

import React, { useState, useEffect } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useMutation } from '@tanstack/react-query'
import { ChevronLeft, Settings, ShieldAlert, CheckCircle2, Save, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  getPricingSettingsServerFn,
  updatePricingSettingsServerFn,
} from '@/modules/pricing/api/pricing-settings.api'
import { ScreenGuard, PermissionGate } from '@/modules/rbac/components/PermissionGate'

export const Route = createFileRoute('/products/price-lists/settings')({
  component: PricingSettingsPage,
})

function PricingSettingsPage() {
  return (
    <ScreenGuard screenKey="products.price_lists.settings">
      <PricingSettingsContent />
    </ScreenGuard>
  )
}

function PricingSettingsContent() {
  const { data: currentSettings, isLoading, refetch } = useQuery({
    queryKey: ['pricing-settings'],
    queryFn: () => getPricingSettingsServerFn(),
  })

  const [formState, setFormState] = useState({
    variantFallbackToProduct: true,
    missingPriceBehavior: 'BLOCK_SALE',
    customerGroupPricingEnabled: true,
    quantityTiersEnabled: true,
    requireCustomerChangeConfirmation: true,
    allowPriceOverride: false,
    requirePriceOverrideReason: true,
    allowZeroPrice: false,
    offlinePricingEnabled: true,
    offlinePricingTtlHours: 24,
  })

  const [savedSuccess, setSavedSuccess] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (currentSettings) {
      setFormState({
        variantFallbackToProduct: currentSettings.variantFallbackToProduct,
        missingPriceBehavior: currentSettings.missingPriceBehavior,
        customerGroupPricingEnabled: currentSettings.customerGroupPricingEnabled,
        quantityTiersEnabled: currentSettings.quantityTiersEnabled,
        requireCustomerChangeConfirmation: currentSettings.requireCustomerChangeConfirmation,
        allowPriceOverride: currentSettings.allowPriceOverride,
        requirePriceOverrideReason: currentSettings.requirePriceOverrideReason,
        allowZeroPrice: currentSettings.allowZeroPrice,
        offlinePricingEnabled: currentSettings.offlinePricingEnabled,
        offlinePricingTtlHours: currentSettings.offlinePricingTtlHours,
      })
    }
  }, [currentSettings])

  const saveMutation = useMutation({
    mutationFn: async () => {
      return await updatePricingSettingsServerFn({
        data: {
          settings: formState as any,
        },
      })
    },
    onSuccess: () => {
      setSavedSuccess(true)
      setErrorMsg(null)
      refetch()
      setTimeout(() => setSavedSuccess(false), 3000)
    },
    onError: (err: any) => {
      setErrorMsg(err?.message || 'Failed to update pricing settings.')
    },
  })

  const handleToggle = (key: keyof typeof formState) => {
    setFormState((prev) => ({
      ...prev,
      [key]: !prev[key],
    }))
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6 max-w-4xl">
      {/* Header */}
      <div className="border-b pb-4">
        <Link
          to="/products/price-lists"
          className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mb-1"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Back to Price Lists
        </Link>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-primary" />
            <h1 className="text-xl font-bold tracking-tight">Pricing Engine Configuration</h1>
          </div>
          <PermissionGate permission="products.pricing.settings.manage">
            <Button
              size="sm"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || isLoading}
              className="gap-1.5 h-8 text-xs"
            >
              <Save className="h-3.5 w-3.5" />
              {saveMutation.isPending ? 'Saving...' : 'Save Settings'}
            </Button>
          </PermissionGate>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          Configure centralized fallback policies, cashier override rules, and POS synchronization.
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 text-emerald-800 dark:text-emerald-200 rounded-lg text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Settings successfully updated and engine cache invalidated.
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-xs flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" />
          {errorMsg}
        </div>
      )}

      <div className="space-y-4 text-xs">
        {/* Fallbacks & Resolution Card */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-sm">Resolution Fallbacks & Missing Price Policy</CardTitle>
            <CardDescription className="text-xs">
              Determine how the engine behaves when prices are missing for a variant or scope.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-foreground">
                  Fallback Variant Price to Base Product
                </div>
                <div className="text-muted-foreground text-[11px]">
                  When a product variant lacks an explicit price, automatically resolve the base
                  product price.
                </div>
              </div>
              <input
                type="checkbox"
                checked={formState.variantFallbackToProduct}
                onChange={() => handleToggle('variantFallbackToProduct')}
                className="h-4 w-4 rounded"
              />
            </div>

            <div className="pt-2 border-t">
              <Label className="text-xs font-semibold">Missing Price Policy</Label>
              <p className="text-[11px] text-muted-foreground mb-2">
                Action taken when neither variant nor product has an active price.
              </p>
              <Select
                value={formState.missingPriceBehavior}
                onValueChange={(val) =>
                  setFormState((prev) => ({ ...prev, missingPriceBehavior: val }))
                }
              >
                <SelectTrigger className="h-8 text-xs max-w-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BLOCK_SALE">Block Sale (Throw UNRESOLVED Error)</SelectItem>
                  <SelectItem value="FALLBACK_TO_DEFAULT">
                    Fallback to Company Default Price List
                  </SelectItem>
                  <SelectItem value="ALLOW_ZERO_PRICE">Allow $0.00 Unit Price</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Commercial Rules Card */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-sm">Pricing Logic & Governance</CardTitle>
            <CardDescription className="text-xs">
              Enable advanced pricing features and override authorizations.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-foreground">Customer Group Pricing</div>
                <div className="text-muted-foreground text-[11px]">
                  Evaluate customer group price list assignments (Rank 600) when resolving prices.
                </div>
              </div>
              <input
                type="checkbox"
                checked={formState.customerGroupPricingEnabled}
                onChange={() => handleToggle('customerGroupPricingEnabled')}
                className="h-4 w-4 rounded"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t">
              <div>
                <div className="font-semibold text-foreground">Volume Quantity Tiers</div>
                <div className="text-muted-foreground text-[11px]">
                  Apply volume discount tier breaks dynamically as transaction quantity increases.
                </div>
              </div>
              <input
                type="checkbox"
                checked={formState.quantityTiersEnabled}
                onChange={() => handleToggle('quantityTiersEnabled')}
                className="h-4 w-4 rounded"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t">
              <div>
                <div className="font-semibold text-foreground">
                  Require Customer-Change Confirmation in POS
                </div>
                <div className="text-muted-foreground text-[11px]">
                  Prompt cashier with itemized price comparison dialog before recalculating cart on
                  customer change.
                </div>
              </div>
              <input
                type="checkbox"
                checked={formState.requireCustomerChangeConfirmation}
                onChange={() => handleToggle('requireCustomerChangeConfirmation')}
                className="h-4 w-4 rounded"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t">
              <div>
                <div className="font-semibold text-foreground">Allow Cashier Price Overrides</div>
                <div className="text-muted-foreground text-[11px]">
                  Permit manual price edits at POS register subject to supervisor thresholds.
                </div>
              </div>
              <input
                type="checkbox"
                checked={formState.allowPriceOverride}
                onChange={() => handleToggle('allowPriceOverride')}
                className="h-4 w-4 rounded"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t">
              <div>
                <div className="font-semibold text-foreground">Require Price Override Reason</div>
                <div className="text-muted-foreground text-[11px]">
                  Mandate an audited reason code and note for every manual price override.
                </div>
              </div>
              <input
                type="checkbox"
                checked={formState.requirePriceOverrideReason}
                onChange={() => handleToggle('requirePriceOverrideReason')}
                className="h-4 w-4 rounded"
              />
            </div>
          </CardContent>
        </Card>

        {/* Offline Cache Card */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-sm">POS Offline Pricing Cache</CardTitle>
            <CardDescription className="text-xs">
              Control local client caching of active price lists for offline resilience.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-foreground">Enable Offline Pricing Cache</div>
                <div className="text-muted-foreground text-[11px]">
                  Sync active price list items into browser client storage.
                </div>
              </div>
              <input
                type="checkbox"
                checked={formState.offlinePricingEnabled}
                onChange={() => handleToggle('offlinePricingEnabled')}
                className="h-4 w-4 rounded"
              />
            </div>

            <div className="pt-2 border-t flex items-center justify-between">
              <div>
                <Label htmlFor="ttl-hours" className="text-xs font-semibold">
                  Offline Cache TTL (Hours)
                </Label>
                <div className="text-[11px] text-muted-foreground">
                  Duration before cached offline prices expire and require online synchronization.
                </div>
              </div>
              <Input
                id="ttl-hours"
                type="number"
                min="1"
                max="168"
                value={formState.offlinePricingTtlHours}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    offlinePricingTtlHours: Number(e.target.value) || 24,
                  }))
                }
                className="w-24 h-8 text-xs font-mono text-center"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
