import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import { authorizePromotionOperation } from '@/modules/promotions/services/promotion-auth.service'
import { couponLifecycleService } from '@/modules/promotions/services/coupon-lifecycle.service'
import {
  promotionCalculationService,
  type PromotionCalculationResult,
} from '@/modules/promotions/services/promotion-calculation.service'
import { promotionSettingsService } from '@/modules/promotions/services/promotion-settings.service'
import { toPromoDecimal } from '@/modules/promotions/utils/promotion-math'

export interface PosPromoCouponSearchItem {
  id: string
  kind: 'PROMOTION' | 'COUPON'
  code: string
  name: string
  promotionId: string
  promotionType: string
  status: string
  availability: 'VALID' | 'UPCOMING'
  validFrom: string
  validTo: string
  rewardSummary: string
  discountPercent?: string | null
  discountAmount?: string | null
  fixedUnitPrice?: string | null
  discountCapAmount?: string | null
  minCartSubtotal?: string | null
  remainingCapacity?: number | null
}

function formatRewardSummary(reward: any, version?: any): string {
  if (!reward) return 'Promo Rule'
  const rawCap = reward.maxDiscountCap ?? version?.discountCapAmount ?? null
  const capSuffix =
    rawCap != null && Number(rawCap) > 0 ? ` (Max ${Number(rawCap).toFixed(2)})` : ''
  switch (reward.rewardType) {
    case 'PERCENTAGE':
      return reward.discountPercent != null
        ? `${Number(reward.discountPercent)}% OFF${capSuffix}`
        : `Percentage OFF${capSuffix}`
    case 'FIXED_AMOUNT':
      return reward.discountAmount != null
        ? `${Number(reward.discountAmount).toFixed(2)} OFF`
        : 'Fixed Discount'
    case 'FIXED_UNIT_PRICE':
      return reward.fixedUnitPrice != null
        ? `Fixed @ ${Number(reward.fixedUnitPrice).toFixed(2)}`
        : 'Fixed Unit Price'
    case 'BUY_X_GET_Y_FREE':
      return reward.buyQuantity && reward.getQuantity
        ? `Buy ${Number(reward.buyQuantity)} Get ${Number(reward.getQuantity)} Free`
        : 'Buy X Get Y Free'
    case 'BUY_X_GET_PERCENT_OFF':
      return reward.discountPercent != null
        ? `Buy ${Number(reward.buyQuantity ?? 1)} Get ${Number(reward.discountPercent)}% OFF${capSuffix}`
        : `Buy X Get % OFF${capSuffix}`
    case 'FREE_GIFT_ITEM':
    case 'FREE_QUANTITY':
      return `Free Gift (${Number(reward.giftQuantity ?? 1)})`
    case 'VOLUME_TIER':
      return `Volume Tier Discount${capSuffix}`
    default:
      return String(reward.rewardType || 'Promotion')
  }
}

function extractMinCartSubtotal(version: any): string | null {
  if (version?.minCartSubtotal != null) {
    return version.minCartSubtotal.toString()
  }
  for (const grp of version?.conditionGroups ?? []) {
    for (const cond of grp?.conditions ?? []) {
      if (
        !cond.isNegated &&
        cond.conditionType === 'CART_SUBTOTAL' &&
        (cond.operator === 'GREATER_THAN_OR_EQUAL' ||
          cond.operator === 'GREATER_THAN' ||
          cond.operator === 'EQUALS')
      ) {
        const val = cond.numericValue ?? cond.minAmount
        if (val != null) return val.toString()
      }
    }
  }
  return null
}

export interface PosPreviewRequest {
  companyId?: string
  branchId: string
  storeId?: string | null
  warehouseId?: string | null
  posTerminalId?: string | null
  salesChannelId?: string | null
  customerId?: string | null
  customerGroupId?: string | null
  priceListId?: string | null
  couponCodes?: string[]
  promotionCodes?: string[]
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
      salesChannelId: input.salesChannelId ?? null,
      customerId: input.customerId ?? null,
      customerGroupId: input.customerGroupId ?? null,
      priceListId: input.priceListId ?? null,
      couponCodes: input.couponCodes ?? [],
      promotionCodes: input.promotionCodes ?? [],
      isSimulation: false,
      lines: input.lines,
    })
  }

  /**
   * Search live promotions and coupons from DB for POS searchable dropdown:
   * - Hides expired items (validTo < now or terminal status EXPIRED/ARCHIVED/DISABLED/CANCELLED/REDEEMED)
   * - Returns currently valid items (validFrom <= now <= validTo) as VALID
   * - Returns scheduled/future items (validFrom > now) as UPCOMING
   */
  async searchEligiblePromotionsAndCoupons(params: {
    companyId: string
    search?: string
    customerId?: string | null
    limit?: number
  }): Promise<PosPromoCouponSearchItem[]> {
    const cid = BigInt(params.companyId)
    const now = new Date()
    const q = params.search?.trim() || ''
    const takeLimit = Math.min(Math.max(1, params.limit ?? 30), 60)

    const [promotions, coupons] = await Promise.all([
      prisma.promotion.findMany({
        where: {
          companyId: cid,
          deletedAt: null,
          status: { in: ['ACTIVE', 'APPROVED', 'SCHEDULED'] },
          validTo: { gte: now },
          ...(q
            ? {
                OR: [
                  { code: { contains: q, mode: 'insensitive' } },
                  { name: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: {
          versions: {
            orderBy: [{ isLocked: 'desc' }, { versionNumber: 'desc' }],
            take: 1,
            include: {
              rewards: { orderBy: { sortOrder: 'asc' }, take: 1 },
              conditionGroups: {
                include: { conditions: { orderBy: { sortOrder: 'asc' } } },
                orderBy: { sortOrder: 'asc' },
              },
            },
          },
        },
        orderBy: [{ priority: 'asc' }, { validFrom: 'asc' }],
        take: takeLimit,
      }),
      prisma.coupon.findMany({
        where: {
          companyId: cid,
          status: { in: ['CREATED', 'ASSIGNED', 'PARTIALLY_REDEEMED'] },
          validTo: { gte: now },
          ...(params.customerId
            ? {
                OR: [
                  { assignedCustomerId: null },
                  { assignedCustomerId: BigInt(params.customerId) },
                ],
              }
            : { assignedCustomerId: null }),
          ...(q
            ? {
                OR: [
                  { codeNormalized: { contains: q.toUpperCase(), mode: 'insensitive' } },
                  { campaign: { name: { contains: q, mode: 'insensitive' } } },
                ],
              }
            : {}),
        },
        include: {
          campaign: {
            include: {
              promotion: {
                include: {
                  versions: {
                    orderBy: [{ isLocked: 'desc' }, { versionNumber: 'desc' }],
                    take: 1,
                    include: {
                      rewards: { orderBy: { sortOrder: 'asc' }, take: 1 },
                      conditionGroups: {
                        include: { conditions: { orderBy: { sortOrder: 'asc' } } },
                        orderBy: { sortOrder: 'asc' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { validTo: 'asc' },
        take: takeLimit,
      }),
    ])

    const results: PosPromoCouponSearchItem[] = []

    for (const p of promotions) {
      const version = p.versions?.[0]
      const reward = version?.rewards?.[0]
      const startsInFuture = new Date(p.validFrom).getTime() > now.getTime()
      const availability: 'VALID' | 'UPCOMING' = startsInFuture ? 'UPCOMING' : 'VALID'
      const capVal = reward?.maxDiscountCap ?? version?.discountCapAmount ?? null

      results.push({
        id: `promo:${p.id.toString()}`,
        kind: 'PROMOTION',
        code: p.code,
        name: p.name,
        promotionId: p.id.toString(),
        promotionType: p.promotionType,
        status: p.status,
        availability,
        validFrom: p.validFrom.toISOString(),
        validTo: p.validTo.toISOString(),
        rewardSummary: formatRewardSummary(reward, version),
        discountPercent: reward?.discountPercent ? reward.discountPercent.toString() : null,
        discountAmount: reward?.discountAmount ? reward.discountAmount.toString() : null,
        fixedUnitPrice: reward?.fixedUnitPrice ? reward.fixedUnitPrice.toString() : null,
        discountCapAmount: capVal ? capVal.toString() : null,
        minCartSubtotal: extractMinCartSubtotal(version),
        remainingCapacity:
          p.maxTotalUses != null ? Math.max(0, p.maxTotalUses - p.currentTotalUses) : null,
      })
    }

    for (const c of coupons) {
      const remaining =
        Number(c.maxRedemptions) - Number(c.currentRedemptions) - Number(c.reservedCount)
      if (remaining <= 0) continue

      const promo = c.campaign?.promotion
      if (!promo || promo.deletedAt || new Date(promo.validTo).getTime() < now.getTime()) {
        continue
      }
      if (['EXPIRED', 'ARCHIVED', 'REJECTED', 'DRAFT'].includes(promo.status)) {
        continue
      }

      const version = promo.versions?.[0]
      const reward = version?.rewards?.[0]
      const startsInFuture =
        new Date(c.validFrom).getTime() > now.getTime() ||
        new Date(promo.validFrom).getTime() > now.getTime()
      const availability: 'VALID' | 'UPCOMING' = startsInFuture ? 'UPCOMING' : 'VALID'
      const capVal = reward?.maxDiscountCap ?? version?.discountCapAmount ?? null

      results.push({
        id: `coupon:${c.id.toString()}`,
        kind: 'COUPON',
        code: c.code,
        name: c.campaign?.name || promo.name,
        promotionId: promo.id.toString(),
        promotionType: promo.promotionType,
        status: c.status,
        availability,
        validFrom: c.validFrom.toISOString(),
        validTo: c.validTo.toISOString(),
        rewardSummary: formatRewardSummary(reward, version),
        discountPercent: reward?.discountPercent ? reward.discountPercent.toString() : null,
        discountAmount: reward?.discountAmount ? reward.discountAmount.toString() : null,
        fixedUnitPrice: reward?.fixedUnitPrice ? reward.fixedUnitPrice.toString() : null,
        discountCapAmount: capVal ? capVal.toString() : null,
        minCartSubtotal: extractMinCartSubtotal(version),
        remainingCapacity: remaining,
      })
    }

    return results.sort((a, b) => {
      if (a.availability !== b.availability) return a.availability === 'VALID' ? -1 : 1
      return a.code.localeCompare(b.code)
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
