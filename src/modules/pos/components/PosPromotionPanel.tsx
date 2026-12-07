import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, Percent, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { DiscountBreakdownCard } from '@/modules/promotions/components/DiscountBreakdownCard'
import { previewPOSPromotionsServerFn } from '../api/pos-checkout.api'
import { usePOSCartStore } from '../stores/pos-cart.store'
import { PosCouponInput } from './PosCouponInput'
import { PosManualDiscountDialog } from './PosManualDiscountDialog'

export interface PosPromotionPanelProps {
  allowDiscounts?: boolean
  maxCashierDiscountPercent?: number
  requireReasonOnDiscount?: boolean
  currencySymbol?: string
  branchId?: string | null
  storeId?: string | null
}

export function PosPromotionPanel({
  allowDiscounts = true,
  maxCashierDiscountPercent,
  currencySymbol = '$',
  branchId,
  storeId,
}: PosPromotionPanelProps) {
  const { t } = useTranslation('pos')
  const {
    items,
    customerId,
    selectedTerminalId,
    selectedWarehouseId,
    appliedCoupons,
    appliedPromotionCodes,
    appliedPromotions,
    giftLines,
    rejectedPromotions,
    couponValidationResults,
    promotionFallbackUsed,
    previewError,
    addCouponCode,
    removeCouponCode,
    addPromotionCode,
    removePromotionCode,
    setPromotionPreview,
    setPreviewLoading,
    setPreviewError,
    updateItemDiscount,
    setOverrideApproval,
    getTotals,
  } = usePOSCartStore()

  const [isRefreshing, setIsRefreshing] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const requestSeqRef = useRef(0)
  const totals = getTotals()

  const runPreview = async () => {
    const reqId = ++requestSeqRef.current
    if (items.length === 0) {
      setIsRefreshing(false)
      setPreviewLoading(false)
      setPreviewError(null)
      setPromotionPreview({
        appliedPromotions: [],
        giftLines: [],
        rejectedPromotions: [],
        couponValidationResults: [],
        totalDiscount: '0.0000',
        fallbackUsed: false,
        lineAllocations: [],
      })
      return
    }

    setIsRefreshing(true)
    setPreviewLoading(true)
    setPreviewError(null)
    try {
      const res = await previewPOSPromotionsServerFn({
        data: {
          branchId: branchId ?? null,
          storeId: storeId ?? null,
          warehouseId: selectedWarehouseId ?? null,
          posTerminalId: selectedTerminalId ?? null,
          priceListId: items.find((i) => i.priceListId)?.priceListId ?? null,
          customerId: customerId ?? null,
          couponCodes: appliedCoupons,
          promotionCodes: appliedPromotionCodes,
          lines: items.map((i, idx) => ({
            lineId: `pos_line_${idx}`,
            inventoryItemId: i.inventoryItemId,
            productId: i.productId ?? null,
            variantId: i.productVariantId ?? null,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
          })),
        },
      })
      if (reqId !== requestSeqRef.current) return
      setPromotionPreview({
        appliedPromotions: res.appliedPromotions.map((p) => ({
          promotionId: p.promotionId,
          code: p.code,
          name: p.name,
          discountAmount: p.discountAmount,
          uncappedDiscountAmount: p.uncappedDiscountAmount,
          wasCapped: p.wasCapped,
          capAmount: p.capAmount ?? null,
          couponCode: p.couponCode ?? null,
        })),
        giftLines: res.giftLines,
        rejectedPromotions: res.rejectedPromotions,
        couponValidationResults: res.couponValidationResults,
        totalDiscount: res.totalDiscount,
        fallbackUsed: res.fallbackUsed,
        lineAllocations: res.lineAllocations,
      })
    } catch (err: any) {
      if (reqId !== requestSeqRef.current) return
      setPreviewError(err?.message || t('cartOps.promotions.previewError'))
    } finally {
      if (reqId === requestSeqRef.current) {
        setIsRefreshing(false)
        setPreviewLoading(false)
      }
    }
  }

  const cartSignature = items
    .map((i) => `${i.inventoryItemId}:${i.quantity}:${i.unitPrice}:${i.discountAmount}:${i.priceListId ?? ''}`)
    .join('|')

  useEffect(() => {
    void runPreview()
  }, [
    cartSignature,
    customerId,
    selectedTerminalId,
    selectedWarehouseId,
    branchId,
    storeId,
    appliedCoupons.join(','),
    appliedPromotionCodes.join(','),
  ])

  return (
    <div className="space-y-2 border-t pt-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {t('cartOps.promotions.title')}
          {maxCashierDiscountPercent !== undefined ? (
            <span className="ms-1 text-[10px] font-normal text-muted-foreground/80">
              {t('cartOps.promotions.capLabel', { percent: maxCashierDiscountPercent })}
            </span>
          ) : null}
        </span>
        <div className="flex items-center gap-1">
          {allowDiscounts && (
            <PermissionGate anyOf={['pos.discount.apply', 'pos.discount.override']}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-[11px]"
                onClick={() => setManualOpen(true)}
                disabled={items.length === 0}
              >
                <Percent className="w-3 h-3 me-1" />
                {t('cartOps.promotions.manualDiscBtn')}
              </Button>
            </PermissionGate>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0"
            onClick={() => {
              void runPreview()
            }}
            disabled={isRefreshing || items.length === 0}
            title={t('cartOps.promotions.recalculateTitle')}
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <PermissionGate anyOf={['pos.sale.create', 'pos.discount.apply']}>
        <PosCouponInput
          appliedCoupons={appliedCoupons}
          appliedPromotionCodes={appliedPromotionCodes}
          appliedPromotions={appliedPromotions}
          rejectedPromotions={rejectedPromotions}
          couponValidationResults={couponValidationResults}
          isEvaluating={isRefreshing}
          currencySymbol={currencySymbol}
          customerId={customerId}
          onAddCoupon={addCouponCode}
          onRemoveCoupon={removeCouponCode}
          onAddPromotionCode={addPromotionCode}
          onRemovePromotionCode={removePromotionCode}
        />
      </PermissionGate>

      {previewError && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{previewError}</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-5 px-1.5 text-[10px] shrink-0"
            onClick={() => {
              void runPreview()
            }}
          >
            {t('cartOps.promotions.retry')}
          </Button>
        </div>
      )}

      <DiscountBreakdownCard
        appliedPromotions={appliedPromotions}
        giftLines={giftLines}
        rejectedPromotions={rejectedPromotions}
        appliedCoupons={appliedCoupons}
        couponValidationResults={couponValidationResults}
        fallbackUsed={promotionFallbackUsed}
        currencySymbol={currencySymbol}
      />

      <PosManualDiscountDialog
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        cartSubtotal={totals.subtotal}
        appliedPromotionsCount={appliedPromotions.length}
        currencySymbol={currencySymbol}
        onAuthorizeSuccess={({ discountAmount, reason, approvedByEmployeeId }) => {
          if (items[0]) {
            updateItemDiscount(items[0].inventoryItemId, discountAmount)
            setOverrideApproval(reason, approvedByEmployeeId)
          }
        }}
      />
    </div>
  )
}
