/**
 * Inventory Item Warehouse Settings Server Functions
 * Feature: 006-inventory-items-tracking
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  AssignWarehouseItemSchema,
  UpdateWarehouseCapabilitiesSchema,
  SetDefaultWarehouseSchema,
  RemoveWarehouseAssignmentSchema,
} from '../schemas/inventory-warehouse.schema'
import {
  getWarehouseSettingsForItem,
  assignWarehouseToItem,
  updateWarehouseCapabilities,
  setDefaultWarehouseForItem,
  removeWarehouseAssignment,
} from '../services/inventory-warehouse.service'

export const getWarehouseSettingsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ inventoryItemId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return getWarehouseSettingsForItem(ctx.companyId, BigInt(data.inventoryItemId))
  })

export const assignWarehouseServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => AssignWarehouseItemSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.warehouses.assign',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return assignWarehouseToItem(ctx.companyId, data, ctx.employeeId)
  })

export const updateWarehouseCapabilitiesServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateWarehouseCapabilitiesSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.warehouses.assign',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return updateWarehouseCapabilities(ctx.companyId, data, ctx.employeeId)
  })

export const setDefaultWarehouseServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SetDefaultWarehouseSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.warehouses.assign',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return setDefaultWarehouseForItem(ctx.companyId, data, ctx.employeeId)
  })

export const removeWarehouseAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RemoveWarehouseAssignmentSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.warehouses.assign',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return removeWarehouseAssignment(
      ctx.companyId,
      BigInt(data.assignmentId),
      data.reason,
      ctx.employeeId
    )
  })

