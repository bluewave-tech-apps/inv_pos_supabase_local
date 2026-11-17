/**
 * Price Items & Quantity Tiers API Server Functions
 * Feature: 012-price-list-engine
 * @module modules/pricing/api/price-items.api
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreatePriceItemRequestSchema,
  UpdatePriceItemRequestSchema,
  QuantityTierInputSchema,
} from '../schemas/price-item.schema'
import { PriceListItemService } from '../services/price-list-item.service'
import { PriceQuantityTierService } from '../services/price-quantity-tier.service'

export const listPriceItemsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      versionId: z.string().min(1),
      search: z.string().optional(),
      productId: z.string().optional(),
      page: z.number().int().optional().default(1),
      pageSize: z.number().int().optional().default(50),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.items.view')
    return await PriceListItemService.listPriceItems(data)
  })

export const getPriceItemByIdServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.items.view')
    return await PriceListItemService.getPriceItemById(data.id)
  })

export const createPriceItemServerFn = createServerFn({ method: 'POST' })
  .validator(CreatePriceItemRequestSchema)
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.items.create')
    return await PriceListItemService.createPriceItem(data)
  })

export const updatePriceItemServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      data: UpdatePriceItemRequestSchema,
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.items.update')
    return await PriceListItemService.updatePriceItem(data.id, data.data)
  })

export const deletePriceItemServerFn = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.items.delete')
    await PriceListItemService.deletePriceItem(data.id)
    return { success: true }
  })

export const setQuantityTiersServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      priceListItemId: z.string().min(1),
      tiers: z.array(QuantityTierInputSchema),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.tiers.manage')
    return await PriceQuantityTierService.setItemTiers(data.priceListItemId, data.tiers)
  })

export const exportPriceListServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ versionId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.items.export')
    const { PriceImportExportService } = await import('../services/price-import-export.service')
    return await PriceImportExportService.exportVersionItems(data.versionId)
  })

export const importPriceListDryRunServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      versionId: z.string().min(1),
      companyId: z.string().optional().default('1'),
      csvContent: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.items.import')
    const { PriceImportExportService } = await import('../services/price-import-export.service')
    return await PriceImportExportService.validateDryRun(data)
  })

export const commitPriceListImportServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      versionId: z.string().min(1),
      companyId: z.string().optional().default('1'),
      rows: z.array(z.any()),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.items.import')
    const { PriceImportExportService } = await import('../services/price-import-export.service')
    return await PriceImportExportService.commitImport(data)
  })

export const generateCostBasedPriceSuggestionsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      versionId: z.string().min(1),
      companyId: z.string().optional().default('1'),
      method: z.enum(['MARGIN', 'MARKUP']),
      targetPercent: z.number().positive(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.pricing.cost_suggestion.view')
    const { CostPriceAdvisorService } = await import('../services/cost-price-advisor.service')
    return await CostPriceAdvisorService.generateSuggestionsForVersion(data)
  })

export const applyCostBasedPriceSuggestionsServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      versionId: z.string().min(1),
      companyId: z.string().optional().default('1'),
      suggestions: z.array(
        z.object({
          productId: z.string(),
          productVariantId: z.string().optional().nullable(),
          unitOfMeasureId: z.string().optional(),
          suggestedPrice: z.string(),
        })
      ),
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission('products.pricing.cost_suggestion.create')
    const { CostPriceAdvisorService } = await import('../services/cost-price-advisor.service')
    return await CostPriceAdvisorService.applySuggestionsToDraftVersion({
      ...data,
      actorEmployeeId: auth.employeeId ?? undefined,
    })
  })


