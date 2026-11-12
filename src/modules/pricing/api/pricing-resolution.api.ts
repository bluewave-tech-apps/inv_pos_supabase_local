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
    return await PricingResolutionService.resolvePrice(data)
  })

export const resolveCartBulkServerFn = createServerFn({ method: 'POST' })
  .validator(BulkPricingResolutionRequestSchema)
  .handler(async ({ data }) => {
    return await PricingResolutionService.resolveCartBulk(data)
  })

export const previewPricingServerFn = createServerFn({ method: 'POST' })
  .validator(PricingResolutionContextSchema)
  .handler(async ({ data }) => {
    return await PricingPreviewService.simulatePricing(data)
  })

export const compareVersionsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      versionAId: z.string().min(1),
      versionBId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    return await PricingPreviewService.compareVersions(data)
  })

