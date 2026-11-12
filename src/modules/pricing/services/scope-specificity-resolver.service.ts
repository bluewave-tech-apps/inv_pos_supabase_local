/**
 * Scope Specificity Hierarchy Resolver
 * Feature: 012-price-list-engine
 * Specificity Ranks:
 *   CUSTOMER (700) > CUSTOMER_GROUP (600) > POS_TERMINAL (500) >
 *   STORE (400) > BRANCH (300) > SALES_CHANNEL (200) > COMPANY (100)
 * @module modules/pricing/services/scope-specificity-resolver.service
 */

import { SPECIFICITY_RANKS } from '../types/pricing.types'
import type { PriceListAssignmentDTO, ScopeType } from '../types/pricing.types'

export interface ScopeResolutionResult {
  status: 'RESOLVED' | 'NO_ASSIGNMENT' | 'CONFLICT'
  assignment: PriceListAssignmentDTO | null
  conflictingAssignments?: PriceListAssignmentDTO[]
  reason?: string
}

export class ScopeSpecificityResolver {
  /**
   * Calculate specificity rank integer for a scope type
   */
  static getSpecificityRank(scopeType: ScopeType): number {
    return SPECIFICITY_RANKS[scopeType] ?? 0
  }

  /**
   * Resolve single winning assignment from a list of candidate assignments
   * applying specificity hierarchy, priority tie-breaker, and tie conflict detection.
   */
  static resolveAssignment(
    candidates: PriceListAssignmentDTO[],
    transactionTimestamp?: string | Date
  ): ScopeResolutionResult {
    if (!candidates || candidates.length === 0) {
      return {
        status: 'NO_ASSIGNMENT',
        assignment: null,
        reason: 'No candidate price list assignments provided.',
      }
    }

    const targetTime = transactionTimestamp
      ? new Date(transactionTimestamp).getTime()
      : Date.now()

    // 1. Filter active assignments within validity window [validFrom, validTo]
    const validCandidates = candidates.filter((a) => {
      if (!a.isActive) return false
      const from = new Date(a.validFrom).getTime()
      if (from > targetTime) return false
      if (a.validTo) {
        const to = new Date(a.validTo).getTime()
        if (to < targetTime) return false
      }
      return true
    })

    if (validCandidates.length === 0) {
      return {
        status: 'NO_ASSIGNMENT',
        assignment: null,
        reason: 'No active price list assignments found for this transaction timestamp.',
      }
    }

    // 2. Sort by specificityRank DESC, then priority DESC
    const sorted = [...validCandidates].sort((a, b) => {
      if (b.specificityRank !== a.specificityRank) {
        return b.specificityRank - a.specificityRank
      }
      return b.priority - a.priority
    })

    const top = sorted[0]

    // 3. Conflict Detection:
    // Check if there are other candidates with the exact same specificityRank and priority
    // that assign a DIFFERENT price list!
    const ties = sorted.filter(
      (c) =>
        c.specificityRank === top.specificityRank &&
        c.priority === top.priority &&
        c.priceListId !== top.priceListId
    )

    if (ties.length > 0) {
      const allConflicting = [top, ...ties]
      return {
        status: 'CONFLICT',
        assignment: null,
        conflictingAssignments: allConflicting,
        reason: `ASSIGNMENT_CONFLICT: Detected ${allConflicting.length} conflicting price list assignments with identical specificity rank (${top.specificityRank}) and priority (${top.priority}).`,
      }
    }

    return {
      status: 'RESOLVED',
      assignment: top,
    }
  }
}
