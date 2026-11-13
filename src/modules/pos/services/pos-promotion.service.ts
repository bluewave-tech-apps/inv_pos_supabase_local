import Decimal from 'decimal.js'
import { authorizePromotionOperation } from '@/modules/promotions/services/promotion-auth.service'
import { couponLifecycleService } from '@/modules/promotions/services/coupon-lifecycle.service'
import {
  promotionCalculationService,
  type PromotionCalculationResult,
} from '@/modules/promotions/services/promotion-calculation.service'
import { promotionSettingsService } from '@/modules/promotions/services/promotion-settings.service'
import { toPromoDecimal } from '@/modules/promotions/utils/promotion-math'

export interface PosPreviewRequest {
  companyId?: string
  branchId: string
  storeId?: string | null
  warehouseId?: string | null
  posTerminalId?: string | null
  customerId?: string | null
  customerGroupId?: string | null
  priceListId?: string | null
  couponCodes?: string[]
  lines: Array<{
    lineId: string
    inventoryItemId: string
    productId?: string | null
    variantId?: string | null
    categoryId?: string | null
    brandId?: string | null
    quantity: string | number
    unitPrice?: string | number
    lineSubtotal?: string | number
  }>
}

export interface ValidateManualDiscountInput {
  companyId: string
  branchId: string
  cashierEmployeeId?: string | null
  approvedByEmployeeId?: string | null
  cartSubtotal: string | number
  manualDiscountAmount: string | number
  appliedPromotionsCount: number
}

export interface ManualDiscountAuthResult {
  allowed: boolean
  requiresSupervisorApproval: boolean
  discountPercent: string
  reason?: string
}

export class PosPromotionService {
  /**
   * Preview live POS promotions, automatic offers, coupons & eligible gift lines
   * with fallback tolerance if calculation fails.
   */
  async previewCartPromotions(input: PosPreviewRequest): Promise<PromotionCalculationResult> {
    return promotionCalculationService.calculate({
      companyId: input.companyId ?? '1',
      branchId: input.branchId,
      storeId: input.storeId ?? null,
      warehouseId: input.warehouseId ?? null,
      posTerminalId: input.posTerminalId ?? null,
      channel: 'POS',
      customerId: input.customerId ?? null,
      customerGroupId: input.customerGroupId ?? null,
      priceListId: input.priceListId ?? null,
      couponCodes: input.couponCodes ?? [],
      isSimulation: false,
      lines: input.lines,
    })
  }

  async validateCouponForPos(params: {
    companyId: string
    code: string
    customerId?: string | null
    branchId?: string | null
  }) {
    return couponLifecycleService.validateCoupon({
      companyId: params.companyId,
      code: params.code,
      customerId: params.customerId ?? null,
      channel: 'POS',
      rateLimitKey: params.branchId ?? params.customerId ?? 'pos',
    })
  }

  async authorizeManualDiscount(
    input: ValidateManualDiscountInput
  ): Promise<ManualDiscountAuthResult> {
    const settings = await promotionSettingsService.getSettings(input.companyId)
    const subtotalDec = toPromoDecimal(input.cartSubtotal)
    const manualDec = Decimal.max(0, toPromoDecimal(input.manualDiscountAmount))

    if (manualDec.lte(0)) {
      return { allowed: true, requiresSupervisorApproval: false, discountPercent: '0.00' }
    }

    if (input.appliedPromotionsCount > 0 && !settings.allowManualDiscountWithPromo) {
      return {
        allowed: false,
        requiresSupervisorApproval: false,
        discountPercent: '0.00',
        reason:
          'Manual discounts cannot be combined with active promotions under current promotion policy.',
      }
    }

    await authorizePromotionOperation({
      permission: 'promotions.pos.manual_discount',
      branchId: input.branchId,
      employeeId: input.cashierEmployeeId ?? null,
    })

    const pct = subtotalDec.gt(0)
      ? manualDec.div(subtotalDec).mul(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      : new Decimal(0)

    const exceedsCap = pct.gt(toPromoDecimal(settings.maxManualDiscountPercent))
    const needsSupervisor = exceedsCap && settings.manualDiscountRequiresApproval

    if (needsSupervisor) {
      if (!input.approvedByEmployeeId) {
        return {
          allowed: false,
          requiresSupervisorApproval: true,
          discountPercent: pct.toFixed(2),
          reason: `Manual discount (${pct.toFixed(2)}%) requires supervisor approval (max unapproved limit: ${settings.maxManualDiscountPercent}%).`,
        }
      }

      if (
        input.cashierEmployeeId &&
        String(input.approvedByEmployeeId) === String(input.cashierEmployeeId)
      ) {
        throw new Error('Cashier cannot self-approve a manual discount override.')
      }

      await authorizePromotionOperation({
        permission: 'promotions.pos.override_stacking',
        branchId: input.branchId,
        employeeId: input.approvedByEmployeeId,
      })
    }

    return {
      allowed: true,
      requiresSupervisorApproval: needsSupervisor,
      discountPercent: pct.toFixed(2),
    }
  }
}

export const posPromotionService = new PosPromotionService()
