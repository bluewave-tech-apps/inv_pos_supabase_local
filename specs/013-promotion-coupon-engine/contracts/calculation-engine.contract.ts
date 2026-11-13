/**
 * Centralized Promotion Calculation & Simulation Engine Contracts
 * Feature: 013-promotion-coupon-engine
 * REST Endpoints: POST /api/promotions/calculate, POST /api/promotions/simulate
 */

import { z } from 'zod'
import { SalesChannelEnum } from './promotions.contract'

export const CartLineInputSchema = z.object({
  lineKey: z.string().min(1),
  productId: z.string().min(1),
  variantId: z.string().optional().nullable(),
  inventoryItemId: z.string().optional().nullable(),
  unitOfMeasureId: z.string().min(1),
  quantity: z.string().min(1), // Decimal string > 0
  // Client prices are NEVER trusted as authoritative; included only for discrepancy comparison/logging
  clientUnitPriceHint: z.string().optional().nullable(),
})

export const PromotionCalculationRequestSchema = z.object({
  companyId: z.string().min(1),
  channel: SalesChannelEnum,
  branchId: z.string().min(1),
  storeId: z.string().optional().nullable(),
  posTerminalId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  currencyId: z.number().int().positive().optional(),
  priceListIdOverride: z.string().optional().nullable(),
  transactionTimestamp: z.string().datetime().optional(),
  items: z.array(CartLineInputSchema).min(1),
  couponCodes: z.array(z.string().min(1)).default([]),
  paymentContext: z
    .object({
      paymentMethod: z.string().optional(),
      gatewayCode: z.string().optional(),
      cardBin: z.string().optional(),
    })
    .optional(),
  deliveryContext: z
    .object({
      deliveryMethod: z.string().optional(),
      deliveryZoneCode: z.string().optional(),
      deliveryServiceCode: z.string().optional(),
      deliveryFee: z.string().optional(),
    })
    .optional(),
  isSimulation: z.boolean().default(false),
})

export type PromotionCalculationRequest = z.infer<typeof PromotionCalculationRequestSchema>

export interface AppliedPromotionBreakdownDTO {
  promotionId: string
  promotionCode: string
  promotionName: string
  promotionVersionId: string
  versionNumber: number
  promotionType: string
  applicationLevel: 'ITEM' | 'QUANTITY' | 'ORDER' | 'SHIPPING' | 'GIFT'
  couponId?: string | null
  couponCode?: string | null
  discountAmount: string
  stackingGroup?: string | null
  priority: number
}

export interface GiftLineDTO {
  sourcePromotionId: string
  sourcePromotionVersionId: string
  sourcePromotionName: string
  productId: string
  variantId?: string | null
  inventoryItemId: string
  unitOfMeasureId: string
  quantity: string
  unitPrice: string
  rewardDiscountAmount: string
  netPrice: string
  stockAvailable: string
  fulfillable: boolean
  shortageReason?: string | null
}

export interface LineDiscountAllocationDTO {
  lineKey: string
  productId: string
  variantId?: string | null
  inventoryItemId?: string | null
  quantity: string
  authoritativeUnitPrice: string
  grossAmount: string
  productDiscount: string
  bundleDiscount: string
  orderDiscountAllocated: string
  couponDiscountAllocated: string
  totalDiscount: string
  taxableAmount: string
  taxAmount: string
  netLineTotal: string
  allocations: Array<{
    promotionId: string
    promotionVersionId: string
    couponId?: string | null
    amount: string
  }>
}

export interface RejectedPromotionDTO {
  promotionId: string
  promotionCode: string
  promotionName: string
  promotionVersionId: string
  rejectionCode:
    | 'OUTSIDE_CHANNEL_SCOPE'
    | 'OUTSIDE_BRANCH_SCOPE'
    | 'OUTSIDE_CUSTOMER_SCOPE'
    | 'OUTSIDE_SCHEDULE'
    | 'CONDITION_NOT_MET'
    | 'MINIMUM_NOT_MET'
    | 'USAGE_LIMIT_REACHED'
    | 'STACKING_CONFLICT'
    | 'INSUFFICIENT_GIFT_STOCK'
    | 'COUPON_REQUIRED'
  reason: string
}

export interface PromotionCalculationResponseDTO {
  calculationReference: string
  calculatedAt: string
  isSimulation: boolean
  currencyCode: string
  subtotal: string
  productDiscounts: string
  bundleDiscounts: string
  giftDiscounts: string
  couponDiscounts: string
  orderDiscounts: string
  shippingDiscounts: string
  totalDiscount: string
  taxableAmount: string
  taxTotal: string
  grandTotal: string
  appliedPromotions: AppliedPromotionBreakdownDTO[]
  appliedCoupons: Array<{
    couponId: string
    code: string
    promotionId: string
    promotionVersionId: string
    discountAmount: string
  }>
  rejectedCoupons: Array<{
    code: string
    reasonCode: string
    reason: string
  }>
  giftLines: GiftLineDTO[]
  lineAllocations: LineDiscountAllocationDTO[]
  promotionVersionReferences: Array<{
    promotionId: string
    promotionVersionId: string
    versionNumber: number
  }>
  rejectedPromotions: RejectedPromotionDTO[]
}

