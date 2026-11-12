/**
 * Price List Items Management Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/price-list-item.service
 */

import { prisma } from '@/lib/db/prisma'
import { Decimal } from 'decimal.js'
import {
  validateQuantityTiersContinuity,
  formatDecimal4,
} from '../utils/pricing-math'
import { PriceListVersionService } from './price-list-version.service'
import type { PriceListItemDTO } from '../types/pricing.types'
import type {
  CreatePriceItemInput,
  UpdatePriceItemInput,
} from '../schemas/price-item.schema'

export interface ListPriceItemsFilter {
  versionId: string | bigint
  search?: string
  productId?: string | bigint
  page?: number
  pageSize?: number
}

export class PriceListItemService {
  /**
   * Add a new Product or Variant selling price to a Draft Version
   */
  static async createPriceItem(input: CreatePriceItemInput): Promise<PriceListItemDTO> {
    const p = prisma as any
    const versionIdBigInt = BigInt(input.versionId)
    const productIdBigInt = BigInt(input.productId)
    const variantIdBigInt = input.productVariantId ? BigInt(input.productVariantId) : null
    const uomIdBigInt = BigInt(input.unitOfMeasureId)

    // 1. Verify parent version exists and is in DRAFT status
    const version = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
    })

    if (!version) {
      throw new Error(`VERSION_NOT_FOUND: Version ${input.versionId} does not exist.`)
    }

    if (PriceListVersionService.isVersionImmutable(version.status)) {
      throw new Error(`CANNOT_MODIFY_IMMUTABLE_VERSION: Version ${version.versionNumber} is ${version.status}. Modifying items is prohibited.`)
    }

    // 2. Validate quantity tiers if provided
    if (input.quantityTiers && input.quantityTiers.length > 0) {
      const tierValidation = validateQuantityTiersContinuity(
        input.quantityTiers.map((t) => ({
          minQuantity: t.minQuantity,
          maxQuantity: t.maxQuantity ?? null,
        }))
      )
      if (!tierValidation.isValid) {
        throw new Error(`INVALID_QUANTITY_TIERS: ${tierValidation.error}`)
      }
    }

    // 3. Atomic creation of item and optional tiers
    const item = await p.$transaction(async (tx: any) => {
      // Check duplicate exact match
      const duplicate = await tx.priceListItem.findFirst({
        where: {
          priceListVersionId: versionIdBigInt,
          productId: productIdBigInt,
          productVariantId: variantIdBigInt,
          unitOfMeasureId: uomIdBigInt,
        },
      })

      if (duplicate) {
        throw new Error('DUPLICATE_PRICE_ITEM: A price entry for this product, variant, and UOM already exists in this version.')
      }

      const created = await tx.priceListItem.create({
        data: {
          priceListVersionId: versionIdBigInt,
          productId: productIdBigInt,
          productVariantId: variantIdBigInt,
          unitOfMeasureId: uomIdBigInt,
          unitPrice: new Decimal(input.unitPrice),
          isActive: true,
        },
      })

      if (input.quantityTiers && input.quantityTiers.length > 0) {
        let seq = 1
        for (const tier of input.quantityTiers) {
          await tx.priceListQuantityTier.create({
            data: {
              priceListItemId: created.id,
              tierSequence: tier.tierSequence ?? seq++,
              minQuantity: new Decimal(tier.minQuantity),
              maxQuantity: tier.maxQuantity ? new Decimal(tier.maxQuantity) : null,
              unitPrice: new Decimal(tier.unitPrice),
            },
          })
        }
      }

      return created
    })

    return this.getPriceItemById(item.id)
  }

  /**
   * Update a price item and its quantity tiers in a Draft Version
   */
  static async updatePriceItem(
    itemId: string | bigint,
    input: UpdatePriceItemInput
  ): Promise<PriceListItemDTO> {
    const p = prisma as any
    const itemIdBigInt = BigInt(itemId)

    // 1. Fetch item and check version immutability
    const existing = await p.priceListItem.findUnique({
      where: { id: itemIdBigInt },
      include: { version: true },
    })

    if (!existing) {
      throw new Error(`ITEM_NOT_FOUND: Price list item ${itemId} was not found.`)
    }

    if (PriceListVersionService.isVersionImmutable(existing.version.status)) {
      throw new Error(`CANNOT_MODIFY_IMMUTABLE_VERSION: Cannot update items in a ${existing.version.status} version.`)
    }

    // 2. Validate tiers if updating tiers
    if (input.quantityTiers && input.quantityTiers.length > 0) {
      const tierValidation = validateQuantityTiersContinuity(
        input.quantityTiers.map((t) => ({
          minQuantity: t.minQuantity,
          maxQuantity: t.maxQuantity ?? null,
        }))
      )
      if (!tierValidation.isValid) {
        throw new Error(`INVALID_QUANTITY_TIERS: ${tierValidation.error}`)
      }
    }

    await p.$transaction(async (tx: any) => {
      // Update item fields
      await tx.priceListItem.update({
        where: { id: itemIdBigInt },
        data: {
          ...(input.unitPrice !== undefined ? { unitPrice: new Decimal(input.unitPrice) } : {}),
          ...(input.unitOfMeasureId ? { unitOfMeasureId: BigInt(input.unitOfMeasureId) } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      })

      // Replace tiers if provided
      if (input.quantityTiers !== undefined) {
        await tx.priceListQuantityTier.deleteMany({
          where: { priceListItemId: itemIdBigInt },
        })

        let seq = 1
        for (const tier of input.quantityTiers) {
          await tx.priceListQuantityTier.create({
            data: {
              priceListItemId: itemIdBigInt,
              tierSequence: tier.tierSequence ?? seq++,
              minQuantity: new Decimal(tier.minQuantity),
              maxQuantity: tier.maxQuantity ? new Decimal(tier.maxQuantity) : null,
              unitPrice: new Decimal(tier.unitPrice),
            },
          })
        }
      }
    })

    return this.getPriceItemById(itemIdBigInt)
  }

  /**
   * Delete a price item (only permitted in Draft versions)
   */
  static async deletePriceItem(itemId: string | bigint): Promise<void> {
    const p = prisma as any
    const itemIdBigInt = BigInt(itemId)

    const existing = await p.priceListItem.findUnique({
      where: { id: itemIdBigInt },
      include: { version: true },
    })

    if (!existing) {
      throw new Error(`ITEM_NOT_FOUND: Price list item ${itemId} was not found.`)
    }

    if (PriceListVersionService.isVersionImmutable(existing.version.status)) {
      throw new Error(`CANNOT_MODIFY_IMMUTABLE_VERSION: Cannot delete items in a ${existing.version.status} version.`)
    }

    await p.$transaction(async (tx: any) => {
      await tx.priceListQuantityTier.deleteMany({
        where: { priceListItemId: itemIdBigInt },
      })
      await tx.priceListItem.delete({
        where: { id: itemIdBigInt },
      })
    })
  }

  /**
   * Get single item by ID
   */
  static async getPriceItemById(itemId: string | bigint): Promise<PriceListItemDTO> {
    const p = prisma as any
    const itemIdBigInt = BigInt(itemId)

    const item = await p.priceListItem.findUnique({
      where: { id: itemIdBigInt },
      include: {
        product: { select: { productCode: true, name: true, primarySku: true } },
        variant: { select: { variantCode: true, variantName: true, sku: true } },
        unitOfMeasure: { select: { code: true, name: true } },
        quantityTiers: { orderBy: { minQuantity: 'asc' } },
      },
    })

    if (!item) {
      throw new Error(`ITEM_NOT_FOUND: Price list item ${itemId} was not found.`)
    }

    return {
      id: item.id.toString(),
      priceListVersionId: item.priceListVersionId.toString(),
      productId: item.productId.toString(),
      productCode: item.product?.productCode,
      productName: item.product?.name,
      productVariantId: item.productVariantId?.toString() ?? null,
      variantCode: item.variant?.variantCode ?? null,
      variantName: item.variant?.variantName ?? null,
      sku: item.variant?.sku ?? item.product?.primarySku ?? null,
      unitOfMeasureId: item.unitOfMeasureId.toString(),
      unitOfMeasureCode: item.unitOfMeasure?.code,
      unitOfMeasureName: item.unitOfMeasure?.name,
      unitPrice: formatDecimal4(item.unitPrice),
      isActive: item.isActive,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
      quantityTiers: item.quantityTiers?.map((t: any) => ({
        id: t.id.toString(),
        priceListItemId: t.priceListItemId.toString(),
        tierSequence: t.tierSequence,
        minQuantity: formatDecimal4(t.minQuantity),
        maxQuantity: t.maxQuantity ? formatDecimal4(t.maxQuantity) : null,
        unitPrice: formatDecimal4(t.unitPrice),
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    }
  }

  /**
   * List items in a version with search and pagination
   */
  static async listPriceItems(filter: ListPriceItemsFilter): Promise<{
    items: PriceListItemDTO[]
    total: number
    page: number
    pageSize: number
  }> {
    const p = prisma as any
    const versionIdBigInt = BigInt(filter.versionId)
    const page = filter.page && filter.page > 0 ? filter.page : 1
    const pageSize = filter.pageSize && filter.pageSize > 0 ? filter.pageSize : 50
    const skip = (page - 1) * pageSize

    const where: any = {
      priceListVersionId: versionIdBigInt,
    }

    if (filter.productId) {
      where.productId = BigInt(filter.productId)
    }

    if (filter.search && filter.search.trim()) {
      const q = filter.search.trim()
      where.OR = [
        { product: { name: { contains: q, mode: 'insensitive' } } },
        { product: { productCode: { contains: q, mode: 'insensitive' } } },
        { product: { primarySku: { contains: q, mode: 'insensitive' } } },
        { variant: { sku: { contains: q, mode: 'insensitive' } } },
        { variant: { variantName: { contains: q, mode: 'insensitive' } } },
      ]
    }

    const [total, records] = await Promise.all([
      p.priceListItem.count({ where }),
      p.priceListItem.findMany({
        where,
        include: {
          product: { select: { productCode: true, name: true, primarySku: true } },
          variant: { select: { variantCode: true, variantName: true, sku: true } },
          unitOfMeasure: { select: { code: true, name: true } },
          quantityTiers: { orderBy: { minQuantity: 'asc' } },
        },
        orderBy: [{ productId: 'asc' }, { productVariantId: 'asc' }],
        skip,
        take: pageSize,
      }),
    ])

    const items: PriceListItemDTO[] = records.map((item: any) => ({
      id: item.id.toString(),
      priceListVersionId: item.priceListVersionId.toString(),
      productId: item.productId.toString(),
      productCode: item.product?.productCode,
      productName: item.product?.name,
      productVariantId: item.productVariantId?.toString() ?? null,
      variantCode: item.variant?.variantCode ?? null,
      variantName: item.variant?.variantName ?? null,
      sku: item.variant?.sku ?? item.product?.primarySku ?? null,
      unitOfMeasureId: item.unitOfMeasureId.toString(),
      unitOfMeasureCode: item.unitOfMeasure?.code,
      unitOfMeasureName: item.unitOfMeasure?.name,
      unitPrice: formatDecimal4(item.unitPrice),
      isActive: item.isActive,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
      quantityTiers: item.quantityTiers?.map((t: any) => ({
        id: t.id.toString(),
        priceListItemId: t.priceListItemId.toString(),
        tierSequence: t.tierSequence,
        minQuantity: formatDecimal4(t.minQuantity),
        maxQuantity: t.maxQuantity ? formatDecimal4(t.maxQuantity) : null,
        unitPrice: formatDecimal4(t.unitPrice),
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    }))

    return { items, total, page, pageSize }
  }
}
