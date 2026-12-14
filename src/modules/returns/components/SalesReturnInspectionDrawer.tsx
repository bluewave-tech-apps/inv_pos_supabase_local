/**
 * Sales Return Inspection Drawer Component
 * Feature: 012-price-list-engine (US6: T061)
 *
 * Displays original transaction purchase unit price vs current active list price,
 * ensuring valuation protection and transparent refund credit inspection.
 */

import { AlertCircle, RotateCcw, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format'

export interface ReturnInspectionItemInfo {
  returnLineId: string
  invoiceNumber: string
  invoiceDate: string
  itemName: string
  itemSku: string
  returnQuantity: string
  originalUnitPrice: string
  currentListPrice?: string | null
  originalPriceListCode?: string | null
  currentPriceListCode?: string | null
  condition: string
  disposition: string
  refundLineTotal: string
  currencyCode?: string
}

interface SalesReturnInspectionDrawerProps {
  item: ReturnInspectionItemInfo | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirmInspection?: (item: ReturnInspectionItemInfo) => void
}

export function SalesReturnInspectionDrawer({
  item,
  open,
  onOpenChange,
  onConfirmInspection,
}: SalesReturnInspectionDrawerProps) {
  const { t, i18n } = useTranslation('returns')

  if (!item) return null

  const currency = item.currencyCode || 'EGP'
  const origPriceNum = Number(item.originalUnitPrice || '0')
  const currPriceNum = Number(item.currentListPrice || item.originalUnitPrice || '0')
  const priceVariance = currPriceNum - origPriceNum
  const hasVariance = Math.abs(priceVariance) > 0.001

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md flex flex-col">
        <SheetHeader>
          <div className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-primary" />
            <SheetTitle>{t('inspectionDrawer.title')}</SheetTitle>
          </div>
          <SheetDescription>
            {t('inspectionDrawer.description', { invoiceNumber: item.invoiceNumber })}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-5 py-4 text-xs">
          {/* Item Banner */}
          <div className="p-3 bg-muted/40 rounded-lg border space-y-1">
            <div className="font-semibold text-sm text-foreground">{item.itemName}</div>
            <div className="text-muted-foreground font-mono">
              {t('inspectionDrawer.skuLabel', { sku: item.itemSku })}
            </div>
            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <Badge variant="outline">
                {t('inspectionDrawer.qtyBadge', {
                  qty: formatLocaleNumber(item.returnQuantity, i18n.language, {
                    maximumFractionDigits: 0,
                  }),
                })}
              </Badge>
              <Badge variant="secondary">{t(`conditions.${item.condition}`, item.condition)}</Badge>
              <Badge variant="secondary">
                {t(`dispositions.${item.disposition}`, item.disposition)}
              </Badge>
            </div>
          </div>

          {/* Pricing Valuation Comparison */}
          <div className="border rounded-lg p-3 space-y-3 bg-card">
            <div className="flex items-center gap-1.5 font-semibold text-sm">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>{t('inspectionDrawer.snapshotTitle')}</span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-2.5 rounded bg-muted/30 border">
                <div className="text-[10px] text-muted-foreground">
                  {t('inspectionDrawer.originalPriceLabel')}
                </div>
                <div className="text-base font-bold text-foreground mt-0.5">
                  {formatLocaleCurrency(origPriceNum, currency, i18n.language)}
                </div>
                {item.originalPriceListCode && (
                  <Badge variant="outline" className="text-[9px] mt-1">
                    {item.originalPriceListCode}
                  </Badge>
                )}
              </div>

              <div className="p-2.5 rounded bg-muted/30 border">
                <div className="text-[10px] text-muted-foreground">
                  {t('inspectionDrawer.currentPriceLabel')}
                </div>
                <div className="text-base font-bold text-muted-foreground mt-0.5">
                  {formatLocaleCurrency(currPriceNum, currency, i18n.language)}
                </div>
                {item.currentPriceListCode && (
                  <Badge variant="outline" className="text-[9px] mt-1">
                    {item.currentPriceListCode}
                  </Badge>
                )}
              </div>
            </div>

            {hasVariance && (
              <div className="p-2.5 rounded bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-blue-900 dark:text-blue-200 space-y-1 text-[11px]">
                <div className="font-semibold flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {t('inspectionDrawer.policyTitle')}
                </div>
                <p>
                  {priceVariance > 0
                    ? t('inspectionDrawer.varianceHigher', {
                        diff: formatLocaleCurrency(Math.abs(priceVariance), currency, i18n.language),
                        orig: formatLocaleCurrency(origPriceNum, currency, i18n.language),
                      })
                    : t('inspectionDrawer.varianceLower', {
                        diff: formatLocaleCurrency(Math.abs(priceVariance), currency, i18n.language),
                        orig: formatLocaleCurrency(origPriceNum, currency, i18n.language),
                      })}
                </p>
              </div>
            )}
          </div>

          {/* Refund Calculation Summary */}
          <div className="p-3 bg-muted/30 rounded-lg border space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">{t('inspectionDrawer.refundBaseRate')}</span>
              <span className="font-mono font-medium">
                {t('inspectionDrawer.perUnit', {
                  price: formatLocaleCurrency(origPriceNum, currency, i18n.language),
                })}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">
                {t('inspectionDrawer.returnedQuantity')}
              </span>
              <span className="font-mono font-medium">
                {formatLocaleNumber(item.returnQuantity, i18n.language, {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 4,
                })}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm font-bold pt-2 border-t text-foreground">
              <span>{t('inspectionDrawer.totalRefundCredit')}</span>
              <span className="text-primary font-mono">
                {formatLocaleCurrency(item.refundLineTotal, currency, i18n.language)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('inspectionDrawer.close')}
          </Button>
          {onConfirmInspection && (
            <Button size="sm" onClick={() => onConfirmInspection(item)}>
              {t('inspectionDrawer.confirm')}
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
