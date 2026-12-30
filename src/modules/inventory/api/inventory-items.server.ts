/**
 * Inventory Items Master Server Functions
 * Feature: 006-inventory-items-tracking
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import { prisma } from '@/lib/db/prisma'
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from '@/modules/warehouse/utils/warehouse-filters'
import { VIRTUAL_TRANSIT_WAREHOUSE_CODE } from '@/modules/transfers/services/transfer-settings.service'
import {
  InventoryItemFilterSchema,
  CreateInventoryItemSchema,
  UpdateInventoryItemSchema,
  ArchiveInventoryItemSchema,
  QuickOnboardInventoryItemSchema,
} from '../schemas/inventory-item.schema'
import {
  listInventoryItems,
  getInventoryItemById,
  createInventoryItem,
  updateInventoryItem,
  archiveInventoryItem,
  listStockableVariantsForOnboarding,
  quickOnboardInventoryItem,
} from '../services/inventory-items.service'

export const getInventoryItemsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => InventoryItemFilterSchema.optional().parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return listInventoryItems(ctx.companyId, data)
  })

export const getInventoryItemByIdServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ id: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return getInventoryItemById(ctx.companyId, BigInt(data.id))
  })

export const createInventoryItemServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateInventoryItemSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.items.create',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return createInventoryItem(ctx.companyId, data, ctx.employeeId)
  })

export const updateInventoryItemServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateInventoryItemSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.items.update',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return updateInventoryItem(ctx.companyId, data, ctx.employeeId)
  })

export const archiveInventoryItemServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ArchiveInventoryItemSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.items.archive',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return archiveInventoryItem(ctx.companyId, BigInt(data.id), data.changeReason, ctx.employeeId)
  })

export const getInventoryOnboardingLookupsServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const ctx = await getTenantContext()
    const [variants, uoms, warehouses] = await Promise.all([
      listStockableVariantsForOnboarding(ctx.companyId),
      prisma.unitOfMeasure.findMany({
        where: { isActive: true },
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true, symbol: true },
      }),
      prisma.warehouse.findMany({
        where: {
          branch: { companyId: ctx.companyId },
          warehouseCode: { not: VIRTUAL_TRANSIT_WAREHOUSE_CODE },
          transitWarehouseSettings: { none: {} },
          ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
        },
        include: {
          branch: { select: { id: true, name: true, branchCode: true } },
          locations: {
            where: { isActive: true },
            select: { id: true, locationCode: true, name: true },
          },
        },
        orderBy: { warehouseCode: 'asc' },
      }),
    ])

    return {
      variants,
      uoms: uoms.map((u) => ({
        id: u.id.toString(),
        code: u.code,
        name: u.name,
        symbol: u.symbol,
      })),
      warehouses: warehouses.map((w) => ({
        id: w.id.toString(),
        warehouseCode: w.warehouseCode,
        name: w.name,
        isCentral: w.isCentral,
        branchId: w.branch.id.toString(),
        branchName: w.branch.name,
        locations: w.locations.map((l) => ({
          id: l.id.toString(),
          locationCode: l.locationCode,
          name: l.name ?? l.locationCode,
        })),
      })),
    }
  })

export const quickOnboardInventoryItemServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => QuickOnboardInventoryItemSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.items.create',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return quickOnboardInventoryItem(ctx.companyId, data, ctx.employeeId)
  })

export const searchActiveInventoryItemsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        productId: z.string().optional(),
        variantId: z.string().nullable().optional(),
        search: z.string().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    const where: any = {
      companyId: ctx.companyId,
      status: 'ACTIVE',
      isArchived: false,
    }

    if (data?.variantId) {
      where.productVariantId = BigInt(data.variantId)
    } else if (data?.productId) {
      where.productVariant = {
        productId: BigInt(data.productId),
        deletedAt: null,
      }
    }

    if (data?.search && data.search.trim()) {
      const q = data.search.trim()
      where.OR = [
        { inventoryCode: { contains: q, mode: 'insensitive' } },
        { productVariant: { sku: { contains: q, mode: 'insensitive' } } },
        { productVariant: { variantName: { contains: q, mode: 'insensitive' } } },
        { productVariant: { product: { name: { contains: q, mode: 'insensitive' } } } },
      ]
    }

    const rows = await prisma.inventoryItem.findMany({
      where,
      include: {
        productVariant: {
          include: {
            product: { select: { id: true, name: true, productCode: true } },
          },
        },
        stockUom: { select: { id: true, code: true, name: true } },
      },
      orderBy: { inventoryCode: 'asc' },
      take: 50,
    })

    return rows.map((row) => ({
      id: row.id.toString(),
      inventoryCode: row.inventoryCode,
      productId: row.productVariant.product.id.toString(),
      productName: row.productVariant.product.name,
      variantId: row.productVariantId.toString(),
      variantName: row.productVariant.variantName,
      sku: row.productVariant.sku,
      stockUomId: row.stockUom.id.toString(),
      stockUomCode: row.stockUom.code,
      stockUomName: row.stockUom.name,
    }))
  })

