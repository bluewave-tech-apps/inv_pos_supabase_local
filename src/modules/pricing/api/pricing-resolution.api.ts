/**
 * Real-Time Pricing Resolution API Server Functions
 * Feature: 012-price-list-engine
 * @module modules/pricing/api/pricing-resolution.api
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  PricingResolutionContextSchema,
  BulkPricingResolutionRequestSchema,
} from '../schemas/pricing-engine.schema'
import { PricingResolutionService } from '../services/pricing-resolution.service'
import { PricingPreviewService } from '../services/pricing-preview.service'

export const resolveItemPriceServerFn = createServerFn({ method: 'POST' })
  .validator(PricingResolutionContextSchema)
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission([
      'products.pricing.resolve',
      'products.pricing.preview',
      'pos.sale.create',
      'sales.orders.create',
    ])
    return await PricingResolutionService.resolvePrice({ ...data, companyId: auth.companyId })
  })

export const resolveCartBulkServerFn = createServerFn({ method: 'POST' })
  .validator(BulkPricingResolutionRequestSchema)
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission([
      'products.pricing.resolve',
      'pos.sale.create',
      'sales.orders.create',
    ])
    return await PricingResolutionService.resolveCartBulk({ ...data, companyId: auth.companyId })
  })

export const previewPricingServerFn = createServerFn({ method: 'POST' })
  .validator(PricingResolutionContextSchema)
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission('products.pricing.preview')
    return await PricingPreviewService.simulatePricing({ ...data, companyId: auth.companyId })
  })

export const compareVersionsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      versionAId: z.string().min(1),
      versionBId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission([
      'products.pricing.preview',
      'products.price_list.version.view',
    ])
    await assertPriceVersionOwnedByCompany(data.versionAId, auth.companyId)
    await assertPriceVersionOwnedByCompany(data.versionBId, auth.companyId)
    return await PricingPreviewService.compareVersions(data)
  })

