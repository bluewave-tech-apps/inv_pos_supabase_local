/**
 * Pricing Governance Math & Approval Context Hashing Utility
 * Feature: 022-sales-pricing-channels
 * - Exact decimal.js arithmetic (zero IEEE-754 float drift)
 * - SHA-256 canonical approval context hashing
 * - Hard-cap monotonicity evaluation for multi-scope PriceOverridePolicies
 * - Post-discount, pre-tax net unit price & bundle/BOGO allocation math
 */

import { createHash } from 'node:crypto'
import { Decimal } from 'decimal.js'
import { formatDecimal4, toDecimal } from './pricing-math'
import {
  OVERRIDE_POLICY_SCOPE_PRECEDENCE,
  type ApprovalContextHashPayload,
  type EffectiveOverridePolicySummary,
  type PriceOverridePolicyDTO,
} from '../types/advanced-pricing.types'

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP })

/**
 * Computes a deterministic SHA-256 hex digest binding an approval to the exact
 * commercial line context. Any change to customer, channel, item, variant, qty,
 * UOM, currency, or requested unit price produces a different hash.
 */
export function computeApprovalContextHash(payload: ApprovalContextHashPayload): string {
  const canonical = [
    `company:${String(payload.companyId).trim()}`,
    `customer:${payload.customerId ? String(payload.customerId).trim() : 'NONE'}`,
    `channel:${payload.salesChannelId ? String(payload.salesChannelId).trim() : 'NONE'}`,
    `product:${String(payload.productId).trim()}`,
    `variant:${payload.variantId ? String(payload.variantId).trim() : 'NONE'}`,
    `qty:${formatDecimal4(toDecimal(payload.quantity))}`,
    `uom:${String(payload.unitOfMeasureId).trim()}`,
    `currency:${String(payload.currencyId).trim()}`,
    `requestedUnitPrice:${formatDecimal4(toDecimal(payload.requestedUnitPrice))}`,
  ].join('|')

  return createHash('sha256').update(canonical, 'utf8').digest('hex')
}

export interface OverrideDeltaMetrics {
  direction: 'INCREASE' | 'DECREASE' | 'NONE'
  referencePrice: string
  requestedPrice: string
  varianceAmount: string
  absoluteReduction: string
  discountPercent: string
  increasePercent: string
}

/**
 * Computes exact override direction, variance, discount %, and increase %
 * against the server-resolved reference unit price.
 * Price increases are strictly separated from price decreases (discountPercent = 0).
 */
export function calculateOverrideDelta(
  referenceUnitPrice: Decimal | string | number,
  requestedUnitPrice: Decimal | string | number
): OverrideDeltaMetrics {
  const ref = toDecimal(referenceUnitPrice)
  const req = toDecimal(requestedUnitPrice)
  const diff = req.minus(ref)

  if (diff.isZero()) {
    return {
      direction: 'NONE',
      referencePrice: formatDecimal4(ref),
      requestedPrice: formatDecimal4(req),
      varianceAmount: '0.0000',
      absoluteReduction: '0.0000',
      discountPercent: '0.0000',
      increasePercent: '0.0000',
    }
  }

  if (diff.lessThan(0)) {
    const reduction = ref.minus(req)
    const discountPct = ref.greaterThan(0)
      ? reduction.dividedBy(ref).times(100)
      : new Decimal(100)
    return {
      direction: 'DECREASE',
      referencePrice: formatDecimal4(ref),
      requestedPrice: formatDecimal4(req),
      varianceAmount: formatDecimal4(diff),
      absoluteReduction: formatDecimal4(reduction),
      discountPercent: formatDecimal4(discountPct),
      increasePercent: '0.0000',
    }
  }

  // Price increase: never counted as a discount
  const increasePct = ref.greaterThan(0)
    ? diff.dividedBy(ref).times(100)
    : new Decimal(100)

  return {
    direction: 'INCREASE',
    referencePrice: formatDecimal4(ref),
    requestedPrice: formatDecimal4(req),
    varianceAmount: formatDecimal4(diff),
    absoluteReduction: '0.0000',
    discountPercent: '0.0000',
    increasePercent: formatDecimal4(increasePct),
  }
}

/**
 * Evaluates a set of matching active PriceOverridePolicy records using:
 * 1. Highest scope precedence (`PRODUCT_VARIANT > PRODUCT > PRODUCT_CATEGORY > USER > ROLE > SALES_CHANNEL > COMPANY`)
 * 2. Hard-cap security monotonicity: any matching policy with `isHardCap = true` clamps
 *    `effectiveMaxDiscountPercent`, `effectiveMaxAbsoluteReduction`, and `allowPriceDecrease`/`allowPriceIncrease`
 *    so lower-level overrides cannot silently widen a hard cap.
 */
export function resolveEffectiveOverridePolicy(
  matchingPolicies: PriceOverridePolicyDTO[]
): EffectiveOverridePolicySummary | null {
  if (!matchingPolicies.length) {
    return null
  }

  // Sort by scope precedence DESC, then stricter maxDiscountPercent ASC for deterministic ties
  const sorted = [...matchingPolicies].sort((a, b) => {
    const rankDiff =
      OVERRIDE_POLICY_SCOPE_PRECEDENCE[b.scopeType] -
      OVERRIDE_POLICY_SCOPE_PRECEDENCE[a.scopeType]
    if (rankDiff !== 0) return rankDiff
    const pctDiff = toDecimal(a.maxDiscountPercent).comparedTo(toDecimal(b.maxDiscountPercent))
    if (pctDiff !== 0) return pctDiff
    return String(a.id).localeCompare(String(b.id))
  })

  const winner = sorted[0]
  let effectiveMaxDiscount = toDecimal(winner.maxDiscountPercent)
  let effectiveMaxAbs: Decimal | null =
    winner.maxAbsoluteReduction != null ? toDecimal(winner.maxAbsoluteReduction) : null
  let allowPriceIncrease = winner.allowPriceIncrease
  let allowPriceDecrease = winner.allowPriceDecrease
  let requireReason = winner.requireReason
  let requireApprovalAboveLimit = winner.requireApprovalAboveLimit
  const approvalPolicyId = winner.approvalPolicyId ?? null

  let hardCapApplied = false
  const hardCapSources: EffectiveOverridePolicySummary['hardCapSources'] = []

  for (const policy of sorted) {
    if (!policy.isHardCap) continue
    hardCapSources.push({
      policyId: policy.id,
      scopeType: policy.scopeType,
      maxDiscountPercent: formatDecimal4(policy.maxDiscountPercent),
      maxAbsoluteReduction:
        policy.maxAbsoluteReduction != null ? formatDecimal4(policy.maxAbsoluteReduction) : null,
    })

    const capPct = toDecimal(policy.maxDiscountPercent)
    if (capPct.lessThan(effectiveMaxDiscount)) {
      effectiveMaxDiscount = capPct
      hardCapApplied = true
    }

    if (policy.maxAbsoluteReduction != null) {
      const capAbs = toDecimal(policy.maxAbsoluteReduction)
      if (effectiveMaxAbs === null || capAbs.lessThan(effectiveMaxAbs)) {
        effectiveMaxAbs = capAbs
        hardCapApplied = true
      }
    }

    if (!policy.allowPriceDecrease && allowPriceDecrease) {
      allowPriceDecrease = false
      hardCapApplied = true
    }
    if (!policy.allowPriceIncrease && allowPriceIncrease) {
      allowPriceIncrease = false
      hardCapApplied = true
    }
    if (policy.requireReason) {
      requireReason = true
    }
    if (policy.requireApprovalAboveLimit) {
      requireApprovalAboveLimit = true
    }
  }

  return {
    winningPolicyId: winner.id,
    winningScopeType: winner.scopeType,
    effectiveMaxDiscountPercent: formatDecimal4(effectiveMaxDiscount),
    effectiveMaxAbsoluteReduction: effectiveMaxAbs !== null ? formatDecimal4(effectiveMaxAbs) : null,
    allowPriceIncrease,
    allowPriceDecrease,
    requireReason,
    requireApprovalAboveLimit,
    approvalPolicyId,
    hardCapApplied,
    hardCapSources,
    evaluatedPolicyCount: sorted.length,
  }
}

export interface NetUnitPriceInput {
  unitPrice: Decimal | string | number
  quantity: Decimal | string | number
  lineDiscountAmount?: Decimal | string | number
  allocatedOrderDiscountAmount?: Decimal | string | number
  allocatedPromotionDiscountAmount?: Decimal | string | number
  taxInclusive?: boolean
  taxRatePercent?: Decimal | string | number
}

/**
 * Computes the post-discount, pre-tax net unit selling price for Minimum Selling Price validation.
 */
export function calculateNetUnitSellingPricePreTax(input: NetUnitPriceInput): string {
  const unit = toDecimal(input.unitPrice)
  const qty = toDecimal(input.quantity)
  if (qty.lessThanOrEqualTo(0)) {
    return '0.0000'
  }

  const grossLine = unit.times(qty)
  const lineDisc = toDecimal(input.lineDiscountAmount ?? 0)
  const orderDisc = toDecimal(input.allocatedOrderDiscountAmount ?? 0)
  const promoDisc = toDecimal(input.allocatedPromotionDiscountAmount ?? 0)

  let netLine = grossLine.minus(lineDisc).minus(orderDisc).minus(promoDisc)
  if (netLine.lessThan(0)) {
    netLine = new Decimal(0)
  }

  if (input.taxInclusive) {
    const taxRate = toDecimal(input.taxRatePercent ?? 0)
    if (taxRate.greaterThan(0)) {
      const divisor = new Decimal(1).plus(taxRate.dividedBy(100))
      netLine = netLine.dividedBy(divisor)
    }
  }

  return formatDecimal4(netLine.dividedBy(qty))
}

/**
 * Evaluates a net unit selling price against an effective minimum selling price.
 */
export function evaluateMinimumPriceFloor(
  netUnitPricePreTax: Decimal | string | number,
  effectiveMinimumPrice: Decimal | string | number
): { isViolation: boolean; shortfallAmount: string } {
  const net = toDecimal(netUnitPricePreTax)
  const floor = toDecimal(effectiveMinimumPrice)

  if (net.lessThan(floor)) {
    return {
      isViolation: true,
      shortfallAmount: formatDecimal4(floor.minus(net)),
    }
  }

  return {
    isViolation: false,
    shortfallAmount: '0.0000',
  }
}

/**
 * Allocates an order-level or bundle/BOGO discount proportionally across paid+gift units
 * to derive the effective net unit price per product group.
 */
export function allocateBundleNetUnitPrice(params: {
  paidUnitPrice: Decimal | string | number
  paidQuantity: Decimal | string | number
  freeQuantity: Decimal | string | number
  additionalDiscountAmount?: Decimal | string | number
}): string {
  const paidQty = toDecimal(params.paidQuantity)
  const freeQty = toDecimal(params.freeQuantity)
  const totalQty = paidQty.plus(freeQty)
  if (totalQty.lessThanOrEqualTo(0)) {
    return '0.0000'
  }
  const paidRevenue = toDecimal(params.paidUnitPrice)
    .times(paidQty)
    .minus(toDecimal(params.additionalDiscountAmount ?? 0))
  const safeRevenue = paidRevenue.lessThan(0) ? new Decimal(0) : paidRevenue
  return formatDecimal4(safeRevenue.dividedBy(totalQty))
}
