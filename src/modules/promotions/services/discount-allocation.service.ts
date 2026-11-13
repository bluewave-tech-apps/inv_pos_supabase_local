import Decimal from 'decimal.js'
import { allocateProportionalDiscount, toPromoDecimal } from '../utils/promotion-math'

export interface AllocationLineInput {
  lineId: string
  unitPrice: string | number
  quantity: string | number
  lineSubtotal: string | number
}

export interface LineDiscountResult {
  lineId: string
  allocatedDiscount: string
}

export class DiscountAllocationService {
  /**
   * Allocates a promotion discount across qualifying lines using exact decimal arithmetic
   * and largest-remainder penny reconciliation.
   */
  allocateOrderDiscount(params: {
    totalDiscount: string | number
    allocationType: string
    lines: AllocationLineInput[]
    perLineDirectDiscounts?: Record<string, string>
  }): LineDiscountResult[] {
    if (!params.lines.length) return []

    // Use exact per-line direct calculation if produced by fixed unit price or BXGY cheapest item
    if (params.perLineDirectDiscounts) {
      return params.lines.map((l) => ({
        lineId: l.lineId,
        allocatedDiscount: toPromoDecimal(params.perLineDirectDiscounts![l.lineId] ?? 0)
          .toDecimalPlaces(4)
          .toFixed(4),
      }))
    }

    const totalDisc = toPromoDecimal(params.totalDiscount)
    if (totalDisc.lte(0)) {
      return params.lines.map((l) => ({ lineId: l.lineId, allocatedDiscount: '0.0000' }))
    }

    if (params.allocationType === 'HIGHEST_PRICE_ITEM') {
      const sorted = [...params.lines].sort(
        (a, b) => Number(b.unitPrice) - Number(a.unitPrice)
      )
      const winner = sorted[0].lineId
      return params.lines.map((l) => ({
        lineId: l.lineId,
        allocatedDiscount:
          l.lineId === winner
            ? Decimal.min(totalDisc, toPromoDecimal(l.lineSubtotal))
                .toDecimalPlaces(4)
                .toFixed(4)
            : '0.0000',
      }))
    }

    if (params.allocationType === 'LOWEST_PRICE_ITEM') {
      const sorted = [...params.lines].sort(
        (a, b) => Number(a.unitPrice) - Number(b.unitPrice)
      )
      const winner = sorted[0].lineId
      return params.lines.map((l) => ({
        lineId: l.lineId,
        allocatedDiscount:
          l.lineId === winner
            ? Decimal.min(totalDisc, toPromoDecimal(l.lineSubtotal))
                .toDecimalPlaces(4)
                .toFixed(4)
            : '0.0000',
      }))
    }

    const allocated = allocateProportionalDiscount({
      totalDiscount: totalDisc,
      lines: params.lines.map((l) => ({
        lineKey: l.lineId,
        eligibleAmount: l.lineSubtotal,
      })),
      decimalPlaces: 2,
    })

    return allocated.map((a) => ({
      lineId: a.lineKey,
      allocatedDiscount: a.allocatedAmount.toFixed(4),
    }))
  }
}

export const discountAllocationService = new DiscountAllocationService()

