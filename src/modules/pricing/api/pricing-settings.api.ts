/**
 * Pricing Settings API Server Functions
 * Feature: 012-price-list-engine (T091)
 * @module modules/pricing/api/pricing-settings.api
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { PricingSettingsService } from '../services/pricing-settings.service'

export const getPricingSettingsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z
      .object({
        companyId: z.string().optional().default('1'),
      })
      .optional()
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission([
      'products.pricing.settings.view',
      'products.pricing.resolve',
    ])
    return await PricingSettingsService.getSettings(data?.companyId || '1')
  })

export const updatePricingSettingsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().optional().default('1'),
      settings: z.object({
        variantFallbackToProduct: z.boolean().optional(),
        missingPriceBehavior: z.enum(['BLOCK_SALE', 'FALLBACK_TO_DEFAULT', 'ALLOW_ZERO_PRICE']).optional(),
        customerGroupPricingEnabled: z.boolean().optional(),
        quantityTiersEnabled: z.boolean().optional(),
        requireCustomerChangeConfirmation: z.boolean().optional(),
        allowPriceOverride: z.boolean().optional(),
        requirePriceOverrideReason: z.boolean().optional(),
        allowZeroPrice: z.boolean().optional(),
        offlinePricingEnabled: z.boolean().optional(),
        offlinePricingTtlHours: z.number().int().min(1).max(168).optional(),
        defaultPriceListId: z.string().optional().nullable(),
      }),
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission('products.pricing.settings.manage')
    return await PricingSettingsService.updateSettings(
      data.companyId || '1',
      data.settings,
      auth.employeeId ?? undefined
    )
  })
