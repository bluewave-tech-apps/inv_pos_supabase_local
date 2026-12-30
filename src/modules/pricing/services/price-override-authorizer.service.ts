/**
 * Supervisor Price Override Authorizer Service
 * Feature: 012-price-list-engine / Extended in 022-sales-pricing-channels (US3: T037)
 *
 * Delegates policy threshold checks to unified PriceOverridePolicyService,
 * verifies supervisor PINs via PosPinService when supervisorEmployeeId is provided,
 * and records immutable audit records via PricingAuditService / PriceChangeAuditService.
 */

import Decimal from 'decimal.js'
import { PricingAuditService } from './pricing-audit.service'
import { priceOverridePolicyService } from './price-override-policy.service'
import { posPinService } from '@/modules/pos/services/pos-pin.service'

export interface AuthorizePriceOverrideInput {
  companyId: string
  originalPrice: string
  proposedPrice: string
  cashierEmployeeId: string
  reasonCode: string
  reasonNotes?: string | null
  supervisorPin?: string | null
  supervisorEmployeeId?: string | null
  terminalId?: string | null
  salesChannelId?: string | null
  productId?: string | null
  variantId?: string | null
  maxCashierDiscountPercent?: number
}

export interface AuthorizePriceOverrideResult {
  authorized: boolean
  originalPrice: string
  proposedPrice: string
  discountPercentage: string
  varianceAmount: string
  requiresSupervisor: boolean
  approvedByEmployeeId?: string
  effectiveMaxDiscountPercent?: string
}

export class PriceOverrideAuthorizerService {
  /**
   * Evaluates and authorizes a cashier manual price override against unified policy
   */
  public static async evaluateAndAuthorizeOverride(
    input: AuthorizePriceOverrideInput
  ): Promise<AuthorizePriceOverrideResult> {
    const origDec = new Decimal(input.originalPrice || '0')
    const propDec = new Decimal(input.proposedPrice || '0')

    if (propDec.isNegative()) {
      throw new Error('Proposed override price cannot be negative.')
    }

    if (!input.reasonCode) {
      throw new Error('A reason code is mandatory for manual price overrides.')
    }

    const variance = propDec.minus(origDec)
    let discountPct = new Decimal(0)

    if (origDec.greaterThan(0) && propDec.lessThan(origDec)) {
      discountPct = origDec.minus(propDec).dividedBy(origDec).times(100)
    }

    const effectivePolicy = await priceOverridePolicyService.resolveEffectivePolicyForContext({
      companyId: input.companyId,
      employeeId: input.cashierEmployeeId,
      salesChannelId: input.salesChannelId ?? null,
      productId: input.productId ?? null,
      productVariantId: input.variantId ?? null,
      legacyFallbackMaxDiscountPercent: input.maxCashierDiscountPercent ?? 10,
    })

    const threshold = new Decimal(effectivePolicy.effectiveMaxDiscountPercent)
    const requiresSupervisor = discountPct.greaterThan(threshold)

    let approvedBy = input.cashierEmployeeId

    if (requiresSupervisor) {
      if (!input.supervisorPin || input.supervisorPin.trim().length === 0) {
        throw new Error(
          `Price override of ${discountPct.toFixed(2)}% exceeds the ${threshold.toFixed(
            0
          )}% cashier threshold and requires supervisor PIN authorization.`
        )
      }

      // Verify real PIN against EmployeePosCredential when supervisorEmployeeId & terminalId are given
      if (input.supervisorEmployeeId && input.terminalId) {
        await posPinService.verifyPin({
          companyId: input.companyId,
          terminalId: input.terminalId,
          employeeId: input.supervisorEmployeeId,
          pin: input.supervisorPin.trim(),
          purpose: 'SUPERVISOR_OVERRIDE',
          actorEmployeeId: input.cashierEmployeeId,
        })
        approvedBy = input.supervisorEmployeeId
      } else {
        approvedBy = `SUPERVISOR:${input.supervisorPin.trim()}`
      }
    }

    await PricingAuditService.logPriceAudit({
      entityType: 'POS_PRICE_OVERRIDE',
      entityId: `${input.cashierEmployeeId}-${Date.now()}`,
      action: 'PRICE_OVERRIDDEN',
      performedBy: approvedBy,
      details: {
        companyId: input.companyId,
        originalPrice: origDec.toFixed(4),
        proposedPrice: propDec.toFixed(4),
        discountPercentage: discountPct.toFixed(2),
        varianceAmount: variance.toFixed(4),
        reasonCode: input.reasonCode,
        reasonNotes: input.reasonNotes,
        requiresSupervisor,
        effectiveMaxDiscountPercent: threshold.toFixed(4),
      },
    })

    return {
      authorized: true,
      originalPrice: origDec.toFixed(4),
      proposedPrice: propDec.toFixed(4),
      discountPercentage: discountPct.toFixed(2),
      varianceAmount: variance.toFixed(4),
      requiresSupervisor,
      approvedByEmployeeId: approvedBy,
      effectiveMaxDiscountPercent: threshold.toFixed(4),
    }
  }
}
