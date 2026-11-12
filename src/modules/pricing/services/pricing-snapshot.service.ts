/**
 * Pricing Snapshot Formatting & Validation Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/pricing-snapshot.service
 */

import { PricingSnapshotSchema } from '../schemas/pricing-engine.schema'
import type { PricingSnapshotDTO, PricingResolutionResult } from '../types/pricing.types'

export class PricingSnapshotService {
  /**
   * Create and validate an immutable point-in-time pricing snapshot record
   */
  static createSnapshot(result: PricingResolutionResult): PricingSnapshotDTO {
    const snapshot: PricingSnapshotDTO = {
      priceListId: result.priceListId ?? '0',
      priceListCode: result.priceListCode ?? 'UNKNOWN',
      priceListName: result.priceListName ?? 'Unknown Price List',
      versionId: result.versionId ?? '0',
      versionNumber: result.versionNumber ?? 1,
      priceListItemId: result.priceListItemId ?? '0',
      quantityTierId: result.quantityTierId ?? null,
      baseUnitPrice: result.baseUnitPrice,
      tierUnitPrice: result.quantityTierUnitPrice ?? null,
      finalUnitPrice: result.finalUnitPrice,
      currencyId: result.currencyId,
      currencyCode: result.currencyCode,
      taxInclusive: result.taxInclusive,
      priceSource: result.priceSource,
      specificityRank: result.specificityRank ?? 0,
      assignmentScope: result.appliedScope ?? 'COMPANY',
      targetEntityId: null,
      resolvedAt: result.pricingTimestamp,
    }

    // Validate against contract schema
    const parseResult = PricingSnapshotSchema.safeParse(snapshot)
    if (!parseResult.success) {
      console.warn('Pricing snapshot validation warning:', parseResult.error.format())
    }

    return snapshot
  }
}
