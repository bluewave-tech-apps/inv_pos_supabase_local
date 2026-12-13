import {
  Barcode,
  Calendar,
  CheckCircle2,
  DollarSign,
  Layers,
  Package,
  Power,
  Tag,
  XCircle,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatLocaleDate } from '@/lib/i18n/format'
import { MinimumSellingPriceCard } from '@/modules/pricing/components/MinimumSellingPriceCard'
import { VariantTaxOverridePanel } from '@/modules/taxes/components/blocks/VariantTaxOverridePanel'
import { useToggleVariantStatus } from '../hooks/useProductVariants'
import type { ProductVariantDto } from '../types/products.types'

interface VariantDetailDrawerProps {
  variant: ProductVariantDto | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function VariantDetailDrawer({ variant, open, onOpenChange }: VariantDetailDrawerProps) {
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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('products.variantDetail.errUpdateStatus'))
    }
  }

  const taxSummary = variant.taxName
    ? `${variant.taxName} (${variant.taxRate}%)`
    : t('products.variantDetail.inheritedFromMaster')
  const baseUomText = variant.baseUomName || t('products.variantDetail.inheritedFromMaster')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:w-[calc(100vw-2rem)] sm:max-w-3xl lg:max-w-5xl max-h-[92dvh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3.5 sm:px-6 sm:py-4 border-b shrink-0 text-start">
          <div className="flex items-start sm:items-center justify-between gap-3 pe-8">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="rounded-lg bg-primary/10 p-2 text-primary shrink-0">
                <Layers className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base sm:text-lg font-bold leading-tight truncate">
                  {variant.variantName}
                </DialogTitle>
                {variant.variantNameAr && (
                  <DialogDescription
                    className="text-xs text-muted-foreground truncate mt-0.5"
                    dir="rtl"
                  >
                    {variant.variantNameAr}
                  </DialogDescription>
                )}
              </div>
            </div>
            <span
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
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
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-xs text-destructive">{error}</div>
          )}

          {/* Compact Overview Bento */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-lg border bg-muted/20 p-3 min-w-0">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Tag className="h-3 w-3 shrink-0" /> {t('products.variantDetail.variantCodeLabel')}
              </span>
              <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                <span dir="ltr" className="inline-block break-all">
                  {variant.variantCode}
                </span>
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3 min-w-0">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Barcode className="h-3 w-3 shrink-0" />{' '}
                {t('products.variantDetail.primarySkuLabel')}
              </span>
              <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                <span dir="ltr" className="inline-block break-all">
                  {variant.sku}
                </span>
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3 min-w-0">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Package className="h-3 w-3 shrink-0" /> {t('products.variantDetail.baseUomLabel')}
              </span>
              <p className="mt-1 text-sm font-medium truncate" title={baseUomText}>
                {baseUomText}
              </p>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3 min-w-0">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <DollarSign className="h-3 w-3 shrink-0" />{' '}
                {t('products.variantDetail.taxOverrideLabel')}
              </span>
              <p className="mt-1 text-sm font-medium truncate" title={taxSummary}>
                {taxSummary}
              </p>
            </div>
          </div>

          {/* Attributes & Timestamps Strip */}
          <div className="rounded-xl border bg-muted/15 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider me-1">
                {t('products.variantDetail.attributeConfigTitle')}
              </span>
              {variant.attributeValues.map((av) => (
                <div
                  key={av.attributeValueId}
                  className="flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-xs shadow-2xs"
                >
                  <span className="text-muted-foreground">{av.attributeName}:</span>
                  {av.colorHex && (
                    <span
                      className="h-3 w-3 rounded-full border border-black/10 shrink-0"
                      style={{ backgroundColor: av.colorHex }}
                    />
                  )}
                  <span className="font-semibold text-foreground">{av.value}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground shrink-0">
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3 shrink-0" /> {t('products.variantDetail.createdLabel')}{' '}
                {formatLocaleDate(variant.createdAt, i18n.language)}
              </span>
              <span>
                {t('products.variantDetail.updatedLabel')}{' '}
                {formatLocaleDate(variant.updatedAt, i18n.language)}
              </span>
            </div>
          </div>

          {/* Two-Column Configuration Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 min-w-0">
              <VariantTaxOverridePanel variantId={variant.id} compact />
            </div>
            <div className="lg:col-span-7 min-w-0">
              <MinimumSellingPriceCard
                productId={variant.productId}
                productVariantId={variant.id}
                defaultUomId={variant.baseUomId ?? undefined}
                compact
              />
            </div>
          </div>
        </div>

        <DialogFooter className="px-4 py-3 sm:px-6 sm:py-3.5 border-t bg-muted/20 shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
          <Button
            type="button"
            variant={variant.isActive ? 'outline' : 'default'}
            size="sm"
            onClick={handleToggleStatus}
            disabled={toggleStatusMutation.isPending}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5"
          >
            <Power className="h-3.5 w-3.5" />
            {toggleStatusMutation.isPending
              ? t('products.variantDetail.updating')
              : variant.isActive
                ? t('products.variantDetail.deactivateVariant')
                : t('products.variantDetail.activateVariant')}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => onOpenChange(false)}
          >
            {t('products.common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
