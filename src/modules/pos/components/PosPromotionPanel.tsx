import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, Percent } from 'lucide-react'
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
}

export function PosPromotionPanel({
  allowDiscounts = true,
  maxCashierDiscountPercent,
  currencySymbol = '$',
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
    promotionFallbackUsed,
    addCouponCode,
    removeCouponCode,
    addPromotionCode,
    removePromotionCode,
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
        lineAllocations: [],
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
        lineAllocations: res.lineAllocations,
      })
    } catch {
      // Preserve current cart if preview temporarily fails
    } finally {
      setIsRefreshing(false)
    }
  }

  const cartSignature = items
    .map((i) => `${i.inventoryItemId}:${i.quantity}:${i.unitPrice}`)
    .join('|')

  useEffect(() => {
    void runPreview()
  }, [cartSignature, customerId, appliedCoupons.join(','), appliedPromotionCodes.join(',')])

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
            onClick={runPreview}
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
          customerId={customerId}
          onAddCoupon={addCouponCode}
          onRemoveCoupon={removeCouponCode}
          onAddPromotionCode={addPromotionCode}
          onRemovePromotionCode={removePromotionCode}
        />
      </PermissionGate>

      <DiscountBreakdownCard
        appliedPromotions={appliedPromotions}
        giftLines={giftLines}
        rejectedPromotions={rejectedPromotions}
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
