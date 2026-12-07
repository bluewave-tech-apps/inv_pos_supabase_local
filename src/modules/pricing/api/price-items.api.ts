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
import type {
  PricingCatalogEntryDTO,
  PricingCatalogLookupResponseDTO,
} from '../types/pricing.types'

export const listPricingCatalogItemsServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ versionId: z.string().min(1) }))
  .handler(async ({ data }): Promise<PricingCatalogLookupResponseDTO> => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission([
      'products.price_list.items.create',
      'products.price_list.items.view',
    ])

    const { prisma } = await import('@/lib/db/prisma')
    const version = await prisma.priceListVersion.findFirst({
      where: {
        id: BigInt(data.versionId),
        priceList: { companyId: BigInt(auth.companyId) },
      },
      select: { priceList: { select: { companyId: true } } },
    })

    if (!version) {
      throw new Error(`VERSION_NOT_FOUND: Price list version #${data.versionId} not found.`)
    }

    const companyId = version.priceList.companyId

    const [products, allUoms, conversions] = await Promise.all([
      prisma.product.findMany({
        where: {
          companyId,
          status: 'ACTIVE',
          deletedAt: null,
        },
        include: {
          category: { select: { name: true } },
          baseUom: { select: { id: true, code: true, name: true } },
          barcodes: {
            where: { isActive: true },
            select: { barcode: true },
          },
          variants: {
            where: { isActive: true, deletedAt: null },
            include: {
              baseUom: { select: { id: true, code: true, name: true } },
              barcodes: {
                where: { isActive: true },
                select: { barcode: true },
              },
              attributeValues: {
                include: {
                  attribute: { select: { name: true } },
                  attributeValue: { select: { value: true } },
                },
              },
            },
            orderBy: { variantName: 'asc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.unitOfMeasure.findMany({
        where: { isActive: true },
        include: { category: { select: { name: true } } },
        orderBy: [{ isBaseUnit: 'desc' }, { name: 'asc' }],
      }),
      prisma.productUnitConversion.findMany({
        where: { companyId, isActive: true },
        include: {
          toUom: { select: { code: true, name: true } },
        },
      }),
    ])

    const entries: PricingCatalogEntryDTO[] = []

    for (const prod of products) {
      const categoryName = prod.category?.name ?? 'General'
      const prodBaseUomId = prod.baseUom.id.toString()
      const prodBaseUomCode = prod.baseUom.code
      const prodBaseUomName = prod.baseUom.name

      entries.push({
        key: `product:${prod.id.toString()}`,
        kind: 'PRODUCT',
        productId: prod.id.toString(),
        productVariantId: null,
        productCode: prod.productCode,
        productName: prod.name,
        variantCode: null,
        variantName: null,
        sku: prod.primarySku,
        barcodes: prod.barcodes.map((b) => b.barcode),
        categoryName,
        baseUomId: prodBaseUomId,
        baseUomCode: prodBaseUomCode,
        baseUomName: prodBaseUomName,
        attributesSummary: null,
      })

      for (const variant of prod.variants) {
        const varBaseUom = variant.baseUom ?? prod.baseUom
        const attrs = variant.attributeValues
          .map((av) => `${av.attribute.name}: ${av.attributeValue.value}`)
          .join(', ')

        entries.push({
          key: `variant:${variant.id.toString()}`,
          kind: 'VARIANT',
          productId: prod.id.toString(),
          productVariantId: variant.id.toString(),
          productCode: prod.productCode,
          productName: prod.name,
          variantCode: variant.variantCode,
          variantName: variant.variantName,
          sku: variant.sku,
          barcodes: variant.barcodes.map((b) => b.barcode),
          categoryName,
          baseUomId: varBaseUom.id.toString(),
          baseUomCode: varBaseUom.code,
          baseUomName: varBaseUom.name,
          attributesSummary: attrs || null,
        })
      }
    }

    return {
      entries,
      uoms: allUoms.map((u) => ({
        id: u.id.toString(),
        code: u.code,
        name: u.name,
        symbol: u.symbol ?? null,
        isBaseUnit: u.isBaseUnit,
        categoryName: u.category?.name ?? 'General',
      })),
      conversions: conversions.map((c) => ({
        id: c.id.toString(),
        productId: c.productId.toString(),
        variantId: c.variantId ? c.variantId.toString() : null,
        fromUomId: c.fromUomId.toString(),
        toUomId: c.toUomId.toString(),
        toUomCode: c.toUom.code,
        toUomName: c.toUom.name,
        conversionFactor: c.conversionFactor.toString(),
      })),
    }
  })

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
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.items.view')
    await assertPriceVersionOwnedByCompany(data.versionId, auth.companyId)
    return await PriceListItemService.listPriceItems(data)
  })

export const getPriceItemByIdServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceItemOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.items.view')
    await assertPriceItemOwnedByCompany(data.id, auth.companyId)
    return await PriceListItemService.getPriceItemById(data.id)
  })

export const createPriceItemServerFn = createServerFn({ method: 'POST' })
  .validator(CreatePriceItemRequestSchema)
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.items.create')
    await assertPriceVersionOwnedByCompany(data.versionId, auth.companyId)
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
    const { requirePricingPermission, assertPriceItemOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.items.update')
    await assertPriceItemOwnedByCompany(data.id, auth.companyId)
    return await PriceListItemService.updatePriceItem(data.id, data.data)
  })

export const deletePriceItemServerFn = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceItemOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.items.delete')
    await assertPriceItemOwnedByCompany(data.id, auth.companyId)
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
    const { requirePricingPermission, assertPriceItemOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.tiers.manage')
    await assertPriceItemOwnedByCompany(data.priceListItemId, auth.companyId)
    return await PriceQuantityTierService.setItemTiers(data.priceListItemId, data.tiers)
  })

export const exportPriceListServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ versionId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.items.export')
    await assertPriceVersionOwnedByCompany(data.versionId, auth.companyId)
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
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.items.import')
    await assertPriceVersionOwnedByCompany(data.versionId, auth.companyId)
    const { PriceImportExportService } = await import('../services/price-import-export.service')
    return await PriceImportExportService.validateDryRun({
      ...data,
      companyId: auth.companyId,
    })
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
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.items.import')
    await assertPriceVersionOwnedByCompany(data.versionId, auth.companyId)
    const { PriceImportExportService } = await import('../services/price-import-export.service')
    return await PriceImportExportService.commitImport({
      ...data,
      companyId: auth.companyId,
    })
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
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.pricing.cost_suggestion.view')
    await assertPriceVersionOwnedByCompany(data.versionId, auth.companyId)
    const { CostPriceAdvisorService } = await import('../services/cost-price-advisor.service')
    return await CostPriceAdvisorService.generateSuggestionsForVersion({
      ...data,
      companyId: auth.companyId,
    })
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
    const { requirePricingPermission, assertPriceVersionOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.pricing.cost_suggestion.create')
    await assertPriceVersionOwnedByCompany(data.versionId, auth.companyId)
    const { CostPriceAdvisorService } = await import('../services/cost-price-advisor.service')
    return await CostPriceAdvisorService.applySuggestionsToDraftVersion({
      ...data,
      companyId: auth.companyId,
      actorEmployeeId: auth.employeeId,
    })
  })


