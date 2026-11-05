/**
 * Inventory Items Master Server Functions
 * Feature: 006-inventory-items-tracking
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import { prisma } from '@/lib/db/prisma'
import {
  InventoryItemFilterSchema,
  CreateInventoryItemSchema,
  UpdateInventoryItemSchema,
  ArchiveInventoryItemSchema,
} from '../schemas/inventory-item.schema'
import {
  listInventoryItems,
  getInventoryItemById,
  createInventoryItem,
  updateInventoryItem,
  archiveInventoryItem,
  listStockableVariantsForOnboarding,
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
    await authorizeOperation({
      requiredPermission: 'inventory.items.create',
      throwOnDenied: false,
    })
    const ctx = await getTenantContext()
    return createInventoryItem(ctx.companyId, data, ctx.employeeId)
  })

export const updateInventoryItemServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateInventoryItemSchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'inventory.items.update',
      throwOnDenied: false,
    })
    const ctx = await getTenantContext()
    return updateInventoryItem(ctx.companyId, data, ctx.employeeId)
  })

export const archiveInventoryItemServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ArchiveInventoryItemSchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'inventory.items.archive',
      throwOnDenied: false,
    })
    const ctx = await getTenantContext()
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
        where: { branch: { companyId: ctx.companyId } },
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

