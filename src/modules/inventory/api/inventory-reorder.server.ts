/**
 * Inventory Reorder Policy Server Functions
 * Feature: 006-inventory-items-tracking
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  SaveReorderPolicySchema,
  ResolveReorderPolicyInputSchema,
  DeleteReorderPolicySchema,
} from '../schemas/inventory-reorder.schema'
import {
  getReorderPoliciesForItem,
  resolveEffectiveReorderPolicy,
  upsertReorderPolicy,
  deactivateReorderPolicy,
  getReorderPolicyHistoryForItem,
} from '../services/inventory-reorder.service'

export const getReorderPoliciesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ inventoryItemId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return getReorderPoliciesForItem(ctx.companyId, BigInt(data.inventoryItemId))
  })

export const resolveEffectiveReorderPolicyServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ResolveReorderPolicyInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return resolveEffectiveReorderPolicy(ctx.companyId, data)
  })

export const upsertReorderPolicyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SaveReorderPolicySchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: data.warehouseId
        ? 'inventory.reorder.manage'
        : 'inventory.items.manage_defaults',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return upsertReorderPolicy(ctx.companyId, data, ctx.employeeId)
  })

export const deleteReorderPolicyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => DeleteReorderPolicySchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.reorder.manage',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return deactivateReorderPolicy(
      ctx.companyId,
      BigInt(data.policyId),
      data.changeReason,
      ctx.employeeId
    )
  })

export const getReorderPolicyHistoryServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ inventoryItemId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return getReorderPolicyHistoryForItem(ctx.companyId, BigInt(data.inventoryItemId))
  })

