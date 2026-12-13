import crypto from 'node:crypto'
import { Decimal, toDecimal, type DecimalValue } from '@/lib/math/decimal'
import type { TaxRoundingMethod } from '../types/tax.types'

export const ZERO = new Decimal(0)
export const HUNDRED = new Decimal(100)

export function parseDecimalStrict(value: DecimalValue | null | undefined, fallback = '0'): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(fallback)
  }
  return toDecimal(value)
}

export function formatDecimal4(value: DecimalValue): string {
  return toDecimal(value).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4)
}

export function formatRate6(value: DecimalValue): string {
  return toDecimal(value).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6)
}

export function mapRoundingMode(method: TaxRoundingMethod): Decimal.Rounding {
  switch (method) {
    case 'HALF_UP':
      return Decimal.ROUND_HALF_UP
    case 'HALF_EVEN':
      return Decimal.ROUND_HALF_EVEN
    case 'UP':
      return Decimal.ROUND_CEIL
    case 'DOWN':
      return Decimal.ROUND_FLOOR
    default:
      return Decimal.ROUND_HALF_UP
  }
}

export function roundTaxDecimal(
  value: DecimalValue,
  method: TaxRoundingMethod,
  precision: number,
): Decimal {
  const clampedPrecision = Math.max(0, Math.min(4, Math.trunc(precision)))
  return toDecimal(value).toDecimalPlaces(clampedPrecision, mapRoundingMode(method))
}

export interface DiscountAllocationLineInput {
  lineId: string
  eligibleAmount: DecimalValue
}

export interface DiscountAllocationResult {
  lineId: string
  allocatedDiscount: Decimal
}

/**
 * Proportionally allocates an order-level discount across eligible lines.
 * Any penny rounding residual is deterministically assigned to the largest eligible line
 * (tie-broken by earliest line index) so allocated amounts sum strictly to the capped discount.
 */
export function allocateOrderDiscountProportionally(
  lines: DiscountAllocationLineInput[],
  orderLevelDiscountAmount: DecimalValue,
  precision = 4,
): DiscountAllocationResult[] {
  const totalRequested = Decimal.max(ZERO, toDecimal(orderLevelDiscountAmount))
  const weights = lines.map((l) => Decimal.max(ZERO, toDecimal(l.eligibleAmount)))
  const totalEligible = weights.reduce((acc, w) => acc.plus(w), ZERO)

  if (totalRequested.isZero() || totalEligible.isZero() || lines.length === 0) {
    return lines.map((l) => ({ lineId: l.lineId, allocatedDiscount: ZERO }))
  }

  const targetTotal = Decimal.min(totalRequested, totalEligible).toDecimalPlaces(
    precision,
    Decimal.ROUND_HALF_UP,
  )

  const allocated = weights.map((w) =>
    targetTotal.times(w).dividedBy(totalEligible).toDecimalPlaces(precision, Decimal.ROUND_HALF_UP),
  )

  const sumAllocated = allocated.reduce((acc, a) => acc.plus(a), ZERO)
  let residual = targetTotal.minus(sumAllocated)

  if (!residual.isZero()) {
    let bestIdx = -1
    let bestWeight = new Decimal(-1)
    for (let i = 0; i < weights.length; i++) {
      if (weights[i].gt(0) && weights[i].gt(bestWeight)) {
        bestWeight = weights[i]
        bestIdx = i
      }
    }
    if (bestIdx >= 0) {
      allocated[bestIdx] = Decimal.max(
        ZERO,
        Decimal.min(weights[bestIdx], allocated[bestIdx].plus(residual)),
      )
      residual = targetTotal.minus(allocated.reduce((acc, a) => acc.plus(a), ZERO))
      // Fallback pass if capping on single line left a tiny residual
      if (!residual.isZero()) {
        for (let i = 0; i < weights.length && !residual.isZero(); i++) {
          const room = weights[i].minus(allocated[i])
          if (residual.gt(0) && room.gt(0)) {
            const delta = Decimal.min(room, residual)
            allocated[i] = allocated[i].plus(delta)
            residual = residual.minus(delta)
          } else if (residual.lt(0) && allocated[i].gt(0)) {
            const delta = Decimal.min(allocated[i], residual.abs())
            allocated[i] = allocated[i].minus(delta)
            residual = residual.plus(delta)
          }
        }
      }
    }
  }

  return lines.map((l, idx) => ({
    lineId: l.lineId,
    allocatedDiscount: allocated[idx],
  }))
}

export interface TaxOverrideHashInput {
  companyId: string
  targetType: 'POS_ACTION' | 'SALES_ORDER'
  lineId: string
  productId: string
  productVariantId?: string | null
  quantity: string
  unitPrice: string
  overrideTaxRate?: string | null
  overrideTaxAmount?: string | null
}

/**
 * Computes a deterministic SHA-256 context hash binding a manual tax override approval
 * strictly to the exact line values so tampered post-approval payloads are rejected.
 */
export function computeTaxOverrideContextHash(input: TaxOverrideHashInput): string {
  const canonical = {
    companyId: String(input.companyId),
    targetType: input.targetType,
    lineId: String(input.lineId),
    productId: String(input.productId),
    productVariantId: input.productVariantId ? String(input.productVariantId) : null,
    quantity: formatDecimal4(input.quantity),
    unitPrice: formatDecimal4(input.unitPrice),
    overrideTaxRate:
      input.overrideTaxRate !== null && input.overrideTaxRate !== undefined
        ? formatRate6(input.overrideTaxRate)
        : null,
    overrideTaxAmount:
      input.overrideTaxAmount !== null && input.overrideTaxAmount !== undefined
        ? formatDecimal4(input.overrideTaxAmount)
        : null,
  }
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex')
}
