/**
 * POS Checkout, Multi-Channel Sales, Gift Inventory & Returns Integration Contracts
 * Feature: 013-promotion-coupon-engine
 */

import { z } from 'zod'
import { SalesChannelEnum } from './promotions.contract'

export const PosPromotionPreviewRequestSchema = z.object({
  companyId: z.string().min(1),
  posTerminalId: z.string().min(1),
  posSessionId: z.string().min(1),
  branchId: z.string().min(1),
  storeId: z.string().min(1),
  warehouseId: z.string().min(1),
  customerId: z.string().optional().nullable(),
  items: z.array(
    z.object({
      lineKey: z.string().min(1),
      inventoryItemId: z.string().min(1),
      productId: z.string().min(1),
      variantId: z.string().optional().nullable(),
      unitOfMeasureId: z.string().min(1),
      quantity: z.string(),
    })
  ),
  couponCodes: z.array(z.string()).default([]),
  paymentMethod: z.string().optional(),
})

export const PosManualDiscountRequestSchema = z.object({
  companyId: z.string().min(1),
  posSessionId: z.string().min(1),
  cashierEmployeeId: z.string().min(1),
  supervisorEmployeeId: z.string().optional().nullable(),
  lineKey: z.string().optional().nullable(), // null = order-level manual discount
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.string(),
  reason: z.string().min(3).max(500),
})

export const PromotionReturnEvaluationRequestSchema = z.object({
  companyId: z.string().min(1),
  salesInvoiceId: z.string().min(1),
  returnLines: z.array(
    z.object({
      salesInvoiceLineId: z.string().min(1),
      returnQuantity: z.string(),
      isGiftReturned: z.boolean().default(false),
    })
  ),
  overrideReturnPolicy: z
    .enum(['RETURN_ALL', 'RECALCULATE_ELIGIBILITY', 'KEEP_GIFT', 'DEDUCT_GIFT_VALUE'])
    .optional(),
})

export interface PromotionReturnEvaluationResultDTO {
  salesInvoiceId: string
  appliedPolicy: 'RETURN_ALL' | 'RECALCULATE_ELIGIBILITY' | 'KEEP_GIFT' | 'DEDUCT_GIFT_VALUE'
  originalPaidNetTotal: string
  previousRefundedTotal: string
  maxAllowedRefundAmount: string
  grossReturnValue: string
  promotionClawbackAmount: string
  giftDeductionAmount: string
  netRefundAmount: string
  requiredGiftReturns: Array<{
    salesInvoiceLineId: string
    inventoryItemId: string
    requiredQuantity: string
    giftUnitValue: string
    sourcePromotionId: string
  }>
  lineRefunds: Array<{
    salesInvoiceLineId: string
    originalUnitPrice: string
    originalAllocatedDiscount: string
    netRefundableLineAmount: string
    taxRefundAmount: string
  }>
  adjustments: Array<{
    promotionApplicationId: string
    promotionId: string
    clawbackAmount: string
    giftDeductionAmount: string
    explanation: string
  }>
}

export const ChannelCheckoutSubmissionSchema = z.object({
  companyId: z.string().min(1),
  channel: SalesChannelEnum,
  branchId: z.string().min(1),
  storeId: z.string().optional().nullable(),
  warehouseId: z.string().min(1),
  customerId: z.string().optional().nullable(),
  currencyId: z.number().int().positive(),
  couponCodes: z.array(z.string()).default([]),
  couponReservationIds: z.array(z.string().uuid()).default([]),
  expectedCalculationReference: z.string().uuid().optional(),
  idempotencyKey: z.string().min(1).max(128),
  items: z.array(
    z.object({
      productId: z.string().min(1),
      variantId: z.string().optional().nullable(),
      inventoryItemId: z.string().min(1),
      unitOfMeasureId: z.string().min(1),
      quantity: z.string(),
    })
  ),
})

