/**
 * Batch/Lot & Tracking Policy Server Functions
 * Feature: 006-inventory-items-tracking (US5 / T045)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  UpdateTrackingPolicySchema,
  CreateBatchSchema,
  UpdateBatchStatusSchema,
  ListBatchesQuerySchema,
} from '../schemas/inventory-tracking.schema'
import {
  updateTrackingPolicy,
  getBatches,
  createBatch,
  updateBatchStatus,
  getAvailableBatchesForIssue,
} from '../services/inventory-batch.service'

export const updateTrackingPolicyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateTrackingPolicySchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'inventory.items.update',
      throwOnDenied: false,
    })
    const ctx = await getTenantContext()
    return updateTrackingPolicy(ctx.companyId, data, ctx.employeeId)
  })

export const getBatchesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ListBatchesQuerySchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return getBatches(ctx.companyId, data)
  })

export const createBatchServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateBatchSchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'inventory.batches.manage',
      throwOnDenied: false,
    })
    const ctx = await getTenantContext()
    return createBatch(ctx.companyId, data, ctx.employeeId)
  })

export const updateBatchStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateBatchStatusSchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'inventory.batches.manage',
      throwOnDenied: false,
    })
    const ctx = await getTenantContext()
    return updateBatchStatus(ctx.companyId, data, ctx.employeeId)
  })

export const getAvailableBatchesForIssueServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ inventoryItemId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return getAvailableBatchesForIssue(ctx.companyId, BigInt(data.inventoryItemId))
  })

