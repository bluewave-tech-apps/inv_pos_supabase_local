/**
 * Pricing Settings Service
 * Feature: 012-price-list-engine (T091)
 *
 * Manages company-wide pricing resolution policies, missing price behavior,
 * override rules, and offline sync parameters.
 */

import { prisma } from '@/lib/db/prisma'
import { PricingResolutionService } from './pricing-resolution.service'
import { PricingAuditService } from './pricing-audit.service'
import type { PricingSettingDTO } from '../types/pricing.types'

export class PricingSettingsService {
  /**
   * Get settings for company
   */
  public static async getSettings(companyId: string | bigint): Promise<PricingSettingDTO> {
    return await PricingResolutionService.getCompanySettings(companyId)
  }

  /**
   * Update settings for company
   */
  public static async updateSettings(
    companyId: string | bigint,
    input: Partial<PricingSettingDTO>,
    actorEmployeeId?: string
  ): Promise<PricingSettingDTO> {
    const p = prisma as any
    const companyIdBigInt = BigInt(companyId)

    const updated = await p.pricingSetting.upsert({
      where: { companyId: companyIdBigInt },
      create: {
        companyId: companyIdBigInt,
        variantFallbackToProduct: input.variantFallbackToProduct ?? true,
        missingPriceBehavior: input.missingPriceBehavior ?? 'BLOCK_SALE',
        customerGroupPricingEnabled: input.customerGroupPricingEnabled ?? true,
        quantityTiersEnabled: input.quantityTiersEnabled ?? true,
        requireCustomerChangeConfirmation: input.requireCustomerChangeConfirmation ?? true,
        allowPriceOverride: input.allowPriceOverride ?? false,
        requirePriceOverrideReason: input.requirePriceOverrideReason ?? true,
        allowZeroPrice: input.allowZeroPrice ?? false,
        offlinePricingEnabled: input.offlinePricingEnabled ?? true,
        offlinePricingTtlHours: input.offlinePricingTtlHours ?? 24,
        defaultPriceListId: input.defaultPriceListId ? BigInt(input.defaultPriceListId) : null,
      },
      update: {
        ...(input.variantFallbackToProduct !== undefined
          ? { variantFallbackToProduct: input.variantFallbackToProduct }
          : {}),
        ...(input.missingPriceBehavior !== undefined
          ? { missingPriceBehavior: input.missingPriceBehavior }
          : {}),
        ...(input.customerGroupPricingEnabled !== undefined
          ? { customerGroupPricingEnabled: input.customerGroupPricingEnabled }
          : {}),
        ...(input.quantityTiersEnabled !== undefined
          ? { quantityTiersEnabled: input.quantityTiersEnabled }
          : {}),
        ...(input.requireCustomerChangeConfirmation !== undefined
          ? { requireCustomerChangeConfirmation: input.requireCustomerChangeConfirmation }
          : {}),
        ...(input.allowPriceOverride !== undefined
          ? { allowPriceOverride: input.allowPriceOverride }
          : {}),
        ...(input.requirePriceOverrideReason !== undefined
          ? { requirePriceOverrideReason: input.requirePriceOverrideReason }
          : {}),
        ...(input.allowZeroPrice !== undefined ? { allowZeroPrice: input.allowZeroPrice } : {}),
        ...(input.offlinePricingEnabled !== undefined
          ? { offlinePricingEnabled: input.offlinePricingEnabled }
          : {}),
        ...(input.offlinePricingTtlHours !== undefined
          ? { offlinePricingTtlHours: input.offlinePricingTtlHours }
          : {}),
        ...(input.defaultPriceListId !== undefined
          ? {
              defaultPriceListId: input.defaultPriceListId
                ? BigInt(input.defaultPriceListId)
                : null,
            }
          : {}),
      },
    })

    // Bust in-memory cache
    PricingResolutionService.clearSettingsCache()

    await PricingAuditService.logPriceAudit({
      entityType: 'PRICING_SETTINGS',
      entityId: companyId.toString(),
      action: 'SETTINGS_UPDATED',
      performedBy: actorEmployeeId,
      details: input as Record<string, unknown>,
    })

    return {
      id: updated.id.toString(),
      companyId: updated.companyId.toString(),
      variantFallbackToProduct: updated.variantFallbackToProduct,
      missingPriceBehavior: updated.missingPriceBehavior,
      customerGroupPricingEnabled: updated.customerGroupPricingEnabled,
      quantityTiersEnabled: updated.quantityTiersEnabled,
      requireCustomerChangeConfirmation: updated.requireCustomerChangeConfirmation,
      allowPriceOverride: updated.allowPriceOverride,
      requirePriceOverrideReason: updated.requirePriceOverrideReason,
      allowZeroPrice: updated.allowZeroPrice,
      offlinePricingEnabled: updated.offlinePricingEnabled,
      offlinePricingTtlHours: updated.offlinePricingTtlHours,
      defaultPriceListId: updated.defaultPriceListId ? updated.defaultPriceListId.toString() : null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    }
  }
}
