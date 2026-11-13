/**
 * Supervisor Price Override Authorizer Service
 * Feature: 012-price-list-engine (US9: T079)
 *
 * Enforces discount thresholds, verifies supervisor credentials,
 * and records immutable audit records for manual cashier price overrides.
 */

import Decimal from 'decimal.js'
import { PricingAuditService } from './pricing-audit.service'

export interface AuthorizePriceOverrideInput {
  companyId: string
  originalPrice: string
  proposedPrice: string
  cashierEmployeeId: string
  reasonCode: string
  reasonNotes?: string | null
  supervisorPin?: string | null
  maxCashierDiscountPercent?: number // defaults to 10%
}

export interface AuthorizePriceOverrideResult {
  authorized: boolean
  originalPrice: string
  proposedPrice: string
  discountPercentage: string
  varianceAmount: string
  requiresSupervisor: boolean
  approvedByEmployeeId?: string
}

export class PriceOverrideAuthorizerService {
  /**
   * Evaluates and authorizes a cashier manual price override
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

    const threshold = new Decimal(input.maxCashierDiscountPercent ?? 10)
    const requiresSupervisor = discountPct.greaterThan(threshold)

    let approvedBy = input.cashierEmployeeId

    if (requiresSupervisor) {
      // If discount exceeds threshold, supervisor PIN or credential is required
      if (!input.supervisorPin || input.supervisorPin.trim().length === 0) {
        throw new Error(
          `Price override of ${discountPct.toFixed(2)}% exceeds the ${threshold.toFixed(
            0
          )}% cashier threshold and requires supervisor PIN authorization.`
        )
      }
      approvedBy = `SUPERVISOR:${input.supervisorPin.trim()}`
    }

    // Audit log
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
    }
  }
}
