/**
 * Stock Lookups Service Layer
 * Feature: 007-stock-balance-engine
 */

import { prisma } from '@/lib/db/prisma'
import type {
  InventoryItemLookupDTO,
  StockCategoryLookupDTO,
  WarehouseLocationLookupDTO,
} from '../types/stock-lookups.types'

/**
 * High-performance inventory items lookup with search, category filter, and rich metadata
 */
export async function searchInventoryItemsLookup(
  companyId: bigint,
  options?: { search?: string; categoryId?: string; limit?: number }
): Promise<InventoryItemLookupDTO[]> {
  const limit = options?.limit ?? 100
  const search = options?.search?.trim()
  const categoryId = options?.categoryId?.trim()

  const where: any = {
    companyId,
    status: 'ACTIVE',
    isArchived: false,
  }

  if (categoryId && categoryId !== 'ALL') {
    try {
      where.productVariant = {
        product: {
          categoryId: BigInt(categoryId),
        },
      }
    } catch {
      // invalid category id bigint
    }
  }

  if (search) {
    where.OR = [
      { inventoryCode: { contains: search, mode: 'insensitive' } },
      { productVariant: { sku: { contains: search, mode: 'insensitive' } } },
      { productVariant: { variantName: { contains: search, mode: 'insensitive' } } },
      { productVariant: { product: { name: { contains: search, mode: 'insensitive' } } } },
    ]
  }

  const items = await prisma.inventoryItem.findMany({
    where,
    take: limit,
    include: {
      productVariant: {
        select: {
          sku: true,
          variantName: true,
          variantCode: true,
          product: {
            select: {
              name: true,
              categoryId: true,
              category: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                },
              },
            },
          },
        },
      },
      stockUom: {
        select: {
          id: true,
          code: true,
          name: true,
        },
      },
      trackingPolicy: {
        select: {
          isBatchTracked: true,
          isSerialTracked: true,
          isExpiryTracked: true,
        },
      },
    },
    orderBy: [
      { productVariant: { product: { name: 'asc' } } },
      { productVariant: { variantName: 'asc' } },
    ],
  })

  return items.map((item) => ({
    id: item.id.toString(),
    inventoryCode: item.inventoryCode,
    sku: item.productVariant.sku,
    productName: item.productVariant.product.name,
    variantName: item.productVariant.variantName,
    categoryId: item.productVariant.product.categoryId.toString(),
    categoryName: item.productVariant.product.category.name,
    categoryCode: item.productVariant.product.category.code,
    stockUomId: item.stockUom.id.toString(),
    stockUomCode: item.stockUom.code,
    isBatchTracked: item.trackingPolicy?.isBatchTracked ?? false,
    isSerialTracked: item.trackingPolicy?.isSerialTracked ?? false,
  }))
}

/**
 * List active product categories for category filter chips
 */
export async function listCategoriesForStock(companyId: bigint): Promise<StockCategoryLookupDTO[]> {
  const categories = await prisma.productCategory.findMany({
    where: {
      companyId,
      isActive: true,
    },
    select: {
      id: true,
      code: true,
      name: true,
    },
    orderBy: {
      name: 'asc',
    },
  })

  return categories.map((c) => ({
    id: c.id.toString(),
    code: c.code,
    name: c.name,
  }))
}

/**
 * List warehouse locations optionally filtered by warehouseId
 */
export async function listWarehouseLocations(
  companyId: bigint,
  warehouseId?: string
): Promise<WarehouseLocationLookupDTO[]> {
  const where: any = {
    isActive: true,
    warehouse: {
      branch: {
        companyId,
      },
    },
  }

  if (warehouseId && warehouseId.trim()) {
    try {
      where.warehouseId = BigInt(warehouseId)
    } catch {
      // invalid bigint warehouseId
    }
  }

  const locations = await prisma.warehouseLocation.findMany({
    where,
    select: {
      id: true,
      warehouseId: true,
      locationCode: true,
      name: true,
      warehouse: {
        select: {
          name: true,
          warehouseCode: true,
        },
      },
    },
    orderBy: [
      { warehouse: { name: 'asc' } },
      { locationCode: 'asc' },
    ],
  })

  return locations.map((loc) => ({
    id: loc.id.toString(),
    warehouseId: loc.warehouseId.toString(),
    warehouseName: loc.warehouse.name,
    warehouseCode: loc.warehouse.warehouseCode,
    locationCode: loc.locationCode,
    name: loc.name || loc.locationCode,
  }))
}

