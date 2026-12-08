import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatLocaleDate } from '@/lib/i18n/format'
import {
  Layers,
  Power,
  Barcode,
  Calendar,
  DollarSign,
  Package,
  CheckCircle2,
  XCircle,
  Tag,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useToggleVariantStatus } from '../hooks/useProductVariants'
import { MinimumSellingPriceCard } from '@/modules/pricing/components/MinimumSellingPriceCard'
import { VariantTaxOverridePanel } from '@/modules/taxes/components/blocks/VariantTaxOverridePanel'
import type { ProductVariantDto } from '../types/products.types'

interface VariantDetailDrawerProps {
  variant: ProductVariantDto | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function VariantDetailDrawer({
  variant,
  open,
  onOpenChange,
}: VariantDetailDrawerProps) {
  const { t, i18n } = useTranslation()
  const toggleStatusMutation = useToggleVariantStatus()
  const [error, setError] = useState<string | null>(null)

  if (!variant) return null

  const handleToggleStatus = async () => {
    setError(null)
    try {
      await toggleStatusMutation.mutateAsync({
        variantId: variant.id,
        isActive: !variant.isActive,
      })
    } catch (err: any) {
      setError(err?.message || t('products.variantDetail.errUpdateStatus'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center justify-between pe-6">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              <DialogTitle className="text-lg font-bold">{variant.variantName}</DialogTitle>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                variant.isActive
                  ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                  : 'bg-muted text-muted-foreground border'
              }`}
            >
              {variant.isActive ? (
                <>
                  <CheckCircle2 className="h-3 w-3" /> {t('products.common.active')}
                </>
              ) : (
                <>
                  <XCircle className="h-3 w-3" /> {t('products.common.inactive')}
                </>
              )}
            </span>
          </div>
          {variant.variantNameAr && (
            <DialogDescription className="text-xs text-muted-foreground" dir="rtl">
              {variant.variantNameAr}
            </DialogDescription>
          )}
        </DialogHeader>

        {error && (
          <div className="rounded-md bg-destructive/10 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        <div className="space-y-4 py-2">
          {/* Quick Identifiers */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border bg-muted/20 p-3">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Tag className="h-3 w-3" /> {t('products.variantDetail.variantCodeLabel')}
              </span>
              <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                {variant.variantCode}
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Barcode className="h-3 w-3" /> {t('products.variantDetail.primarySkuLabel')}
              </span>
              <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                {variant.sku}
              </p>
            </div>
          </div>

          {/* Attributes */}
          <div className="rounded-lg border p-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              {t('products.variantDetail.attributeConfigTitle')}
            </h4>
            <div className="flex flex-wrap gap-2">
              {variant.attributeValues.map((av) => (
                <div
                  key={av.attributeValueId}
                  className="flex items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-xs shadow-2xs"
                >
                  <span className="text-muted-foreground">{av.attributeName}:</span>
                  {av.colorHex && (
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-black/10"
                      style={{ backgroundColor: av.colorHex }}
                    />
                  )}
                  <span className="font-semibold text-foreground">{av.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Tax & UOM */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border p-3">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Package className="h-3 w-3" /> {t('products.variantDetail.baseUomLabel')}
              </span>
              <p className="mt-1 text-sm font-medium">
                {variant.baseUomName || t('products.variantDetail.inheritedFromMaster')}
              </p>
            </div>

            <div className="rounded-lg border p-3">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <DollarSign className="h-3 w-3" /> {t('products.variantDetail.taxOverrideLabel')}
              </span>
              <p className="mt-1 text-sm font-medium">
                {variant.taxName
                  ? `${variant.taxName} (${variant.taxRate}%)`
                  : t('products.variantDetail.inheritedFromMaster')}
              </p>
            </div>
          </div>

          {/* Timestamps */}
          <div className="rounded-lg border bg-muted/10 p-3 text-xs text-muted-foreground flex items-center justify-between">
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" /> {t('products.variantDetail.createdLabel')}{' '}
              {formatLocaleDate(variant.createdAt, i18n.language)}
            </span>
            <span>
              {t('products.variantDetail.updatedLabel')}{' '}
              {formatLocaleDate(variant.updatedAt, i18n.language)}
            </span>
          </div>

          <VariantTaxOverridePanel variantId={variant.id} />

          <MinimumSellingPriceCard
            productId={variant.productId}
            productVariantId={variant.id}
            defaultUomId={variant.baseUomId ?? undefined}
            compact
          />
        </div>

        <DialogFooter className="flex items-center justify-between sm:justify-between border-t pt-4">
          <Button
            type="button"
            variant={variant.isActive ? 'outline' : 'default'}
            size="sm"
            onClick={handleToggleStatus}
            disabled={toggleStatusMutation.isPending}
            className="flex items-center gap-1.5"
          >
            <Power className="h-3.5 w-3.5" />
            {toggleStatusMutation.isPending
              ? t('products.variantDetail.updating')
              : variant.isActive
              ? t('products.variantDetail.deactivateVariant')
              : t('products.variantDetail.activateVariant')}
          </Button>

          <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            {t('products.common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
