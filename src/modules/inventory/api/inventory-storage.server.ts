/**
 * Inventory Storage Constraints Server Functions
 * Feature: 006-inventory-items-tracking (US4 / T038)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  SaveStorageConstraintSchema,
  ResolveStorageConstraintsInputSchema,
  DeleteStorageConstraintInputSchema,
} from '../schemas/inventory-storage.schema'
import {
  getStorageConstraintsForItem,
  resolveEffectiveStorageConstraints,
  upsertStorageConstraint,
  deleteStorageConstraint,
} from '../services/inventory-storage.service'

export const getStorageConstraintsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ inventoryItemId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return getStorageConstraintsForItem(ctx.companyId, BigInt(data.inventoryItemId))
  })

export const resolveEffectiveStorageConstraintsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ResolveStorageConstraintsInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return resolveEffectiveStorageConstraints(ctx.companyId, data)
  })

export const upsertStorageConstraintServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SaveStorageConstraintSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: data.warehouseId
        ? 'inventory.storage.manage'
        : 'inventory.items.manage_defaults',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return upsertStorageConstraint(ctx.companyId, data, ctx.employeeId)
  })

export const deleteStorageConstraintServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => DeleteStorageConstraintInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.storage.manage',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return deleteStorageConstraint(
      ctx.companyId,
      BigInt(data.constraintId),
      data.changeReason,
      ctx.employeeId
    )
  })

export const getWarehouseLocationsForStorageServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ warehouseId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    const locations = await prisma.warehouseLocation.findMany({
      where: {
        warehouseId: BigInt(data.warehouseId),
        warehouse: { branch: { companyId: ctx.companyId } },
        isActive: true,
      },
      select: {
        id: true,
        locationCode: true,
        name: true,
      },
      orderBy: { locationCode: 'asc' },
    })

    return locations.map((loc) => ({
      id: loc.id.toString(),
      locationCode: loc.locationCode,
      name: loc.name ?? loc.locationCode,
    }))
  })

