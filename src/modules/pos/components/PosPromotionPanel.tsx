import React, { useEffect, useState } from 'react'
import { RefreshCw, Percent } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DiscountBreakdownCard } from '@/modules/promotions/components/DiscountBreakdownCard'
import { previewPOSPromotionsServerFn } from '../api/pos-checkout.api'
import { usePOSCartStore } from '../stores/pos-cart.store'
import { PosCouponInput } from './PosCouponInput'
import { PosManualDiscountDialog } from './PosManualDiscountDialog'

export function PosPromotionPanel() {
  const {
    items,
    customerId,
    selectedTerminalId,
    selectedWarehouseId,
    appliedCoupons,
    appliedPromotions,
    giftLines,
    rejectedPromotions,
    promotionFallbackUsed,
    addCouponCode,
    removeCouponCode,
    setPromotionPreview,
    updateItemDiscount,
    setOverrideApproval,
    getTotals,
  } = usePOSCartStore()

  const [isRefreshing, setIsRefreshing] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const totals = getTotals()

  const runPreview = async () => {
    if (items.length === 0) {
      setPromotionPreview({
        appliedPromotions: [],
        giftLines: [],
        rejectedPromotions: [],
        totalDiscount: '0.0000',
        fallbackUsed: false,
      })
      return
    }

    setIsRefreshing(true)
    try {
      const res = await previewPOSPromotionsServerFn({
        data: {
          warehouseId: selectedWarehouseId ?? null,
          posTerminalId: selectedTerminalId ?? null,
          customerId: customerId ?? null,
          couponCodes: appliedCoupons,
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
      setPromotionPreview({
        appliedPromotions: res.appliedPromotions.map((p) => ({
          promotionId: p.promotionId,
          code: p.code,
          name: p.name,
          discountAmount: p.discountAmount,
          couponCode: p.couponCode ?? null,
        })),
        giftLines: res.giftLines,
        rejectedPromotions: res.rejectedPromotions,
        totalDiscount: res.totalDiscount,
        fallbackUsed: res.fallbackUsed,
      })
    } catch {
      // Preserve current cart if preview temporarily fails
    } finally {
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    void runPreview()
  }, [items.length, customerId, appliedCoupons.join(',')])

  return (
    <div className="space-y-2 border-t pt-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Promotions & Coupons
        </span>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-[11px]"
            onClick={() => setManualOpen(true)}
            disabled={items.length === 0}
          >
            <Percent className="w-3 h-3 mr-1" />
            Manual Disc
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0"
            onClick={runPreview}
            disabled={isRefreshing || items.length === 0}
            title="Recalculate Promotions"
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <PosCouponInput
        appliedCoupons={appliedCoupons}
        customerId={customerId}
        onAddCoupon={addCouponCode}
        onRemoveCoupon={removeCouponCode}
      />

      <DiscountBreakdownCard
        appliedPromotions={appliedPromotions}
        giftLines={giftLines}
        rejectedPromotions={rejectedPromotions}
        fallbackUsed={promotionFallbackUsed}
      />

      <PosManualDiscountDialog
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        cartSubtotal={totals.subtotal}
        appliedPromotionsCount={appliedPromotions.length}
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

