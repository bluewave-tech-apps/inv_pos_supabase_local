/**
 * Pricing Settings Screen Route
 * Feature: 012-price-list-engine (T092)
 * @module routes/products/price-lists/settings
 */

import React, { useState, useEffect } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation('pricing')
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
      setErrorMsg(err?.message || t('routes.settings.errSave'))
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
          <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {t('routes.settings.backToLists')}
        </Link>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-primary" />
            <h1 className="text-xl font-bold tracking-tight">{t('routes.settings.title')}</h1>
          </div>
          <PermissionGate permission="products.pricing.settings.manage">
            <Button
              size="sm"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || isLoading}
              className="gap-1.5 h-8 text-xs"
            >
              <Save className="h-3.5 w-3.5" />
              {saveMutation.isPending ? t('common.saving') : t('routes.settings.saveBtn')}
            </Button>
          </PermissionGate>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          {t('routes.settings.subtitle')}
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 text-emerald-800 dark:text-emerald-200 rounded-lg text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {t('routes.settings.savedBanner')}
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
            <CardTitle className="text-sm">{t('routes.settings.fallbackCardTitle')}</CardTitle>
            <CardDescription className="text-xs">
              {t('routes.settings.fallbackCardDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-foreground">
                  {t('routes.settings.variantFallbackLabel')}
                </div>
                <div className="text-muted-foreground text-[11px]">
                  {t('routes.settings.variantFallbackDesc')}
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
              <Label className="text-xs font-semibold">{t('routes.settings.missingPriceLabel')}</Label>
              <p className="text-[11px] text-muted-foreground mb-2">
                {t('routes.settings.missingPriceDesc')}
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
                  <SelectItem value="BLOCK_SALE">{t('routes.settings.missingBlockSale')}</SelectItem>
                  <SelectItem value="FALLBACK_TO_DEFAULT">
                    {t('routes.settings.missingFallbackDefault')}
                  </SelectItem>
                  <SelectItem value="ALLOW_ZERO_PRICE">{t('routes.settings.missingAllowZero')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Commercial Rules Card */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-sm">{t('routes.settings.governanceCardTitle')}</CardTitle>
            <CardDescription className="text-xs">
              {t('routes.settings.governanceCardDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-foreground">{t('routes.settings.customerGroupPricingLabel')}</div>
                <div className="text-muted-foreground text-[11px]">
                  {t('routes.settings.customerGroupPricingDesc')}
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
                <div className="font-semibold text-foreground">{t('routes.settings.quantityTiersLabel')}</div>
                <div className="text-muted-foreground text-[11px]">
                  {t('routes.settings.quantityTiersDesc')}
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
                  {t('routes.settings.customerChangeConfirmLabel')}
                </div>
                <div className="text-muted-foreground text-[11px]">
                  {t('routes.settings.customerChangeConfirmDesc')}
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
                <div className="font-semibold text-foreground">{t('routes.settings.allowOverrideLabel')}</div>
                <div className="text-muted-foreground text-[11px]">
                  {t('routes.settings.allowOverrideDesc')}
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
                <div className="font-semibold text-foreground">{t('routes.settings.requireOverrideReasonLabel')}</div>
                <div className="text-muted-foreground text-[11px]">
                  {t('routes.settings.requireOverrideReasonDesc')}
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
            <CardTitle className="text-sm">{t('routes.settings.offlineCardTitle')}</CardTitle>
            <CardDescription className="text-xs">
              {t('routes.settings.offlineCardDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-foreground">{t('routes.settings.enableOfflineLabel')}</div>
                <div className="text-muted-foreground text-[11px]">
                  {t('routes.settings.enableOfflineDesc')}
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
                  {t('routes.settings.offlineTtlLabel')}
                </Label>
                <div className="text-[11px] text-muted-foreground">
                  {t('routes.settings.offlineTtlDesc')}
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
