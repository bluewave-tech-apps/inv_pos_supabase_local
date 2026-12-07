/**
 * Stores Server Functions (TanStack Start)
 * Feature: 005-store-warehouse-assignment
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreateStoreSchema,
  UpdateStoreSchema,
  StoreFilterSchema,
  StoreStatusSchema,
} from '../schemas/store.schema'
import { StoresService } from '../services/stores.service'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import type {
  StoreSummaryDTO,
  StoreDetailDTO,
  PaginatedStoresDTO,
} from '../types/store.types'

/**
 * List & Filter Stores
 */
export const getStoresServerFn = createServerFn({ method: 'POST' })
  .validator((filter: unknown) => StoreFilterSchema.parse(filter || {}))
  .handler(async ({ data }): Promise<PaginatedStoresDTO> => {
    await requireAuthenticatedContext({
      requiredPermission: ['organization.store.view', 'organization.store.view_details'],
    })
    return StoresService.getStores(data)
  })

/**
 * Retrieve Store by ID
 */
export const getStoreByIdServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => z.string().uuid().parse(id))
  .handler(async ({ data }): Promise<StoreDetailDTO> => {
    const { employeeId } = await getTenantContext()
    if (!employeeId) throw new Error('UNAUTHORIZED: Active employee context required')
    await authorizeOperation({
      requiredPermission: 'organization.store.view_details',
      employeeId: employeeId.toString(),
      throwOnDenied: true,
    })
    return StoresService.getStoreById(data)
  })

/**
 * Create a new Store
 */
export const createStoreServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => CreateStoreSchema.parse(input))
  .handler(async ({ data }): Promise<StoreSummaryDTO> => {
    const { employeeId } = await getTenantContext()
    if (!employeeId) throw new Error('UNAUTHORIZED: Active employee context required')

    await authorizeOperation({
      requiredPermission: 'organization.store.create',
      branchId: data.branchId,
      employeeId: employeeId.toString(),
      throwOnDenied: true,
    })

    return StoresService.createStore(data, employeeId)
  })

/**
 * Update Store Configurations
 */
export const updateStoreServerFn = createServerFn({ method: 'POST' })
  .validator((payload: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        data: UpdateStoreSchema,
      })
      .parse(payload)
  )
  .handler(async ({ data }): Promise<StoreSummaryDTO> => {
    const { employeeId } = await getTenantContext()
    if (!employeeId) throw new Error('UNAUTHORIZED: Active employee context required')
    await authorizeOperation({
      requiredPermission: 'organization.store.update',
      employeeId: employeeId.toString(),
      throwOnDenied: true,
    })
    return StoresService.updateStore(data.id, data.data, employeeId)
  })

/**
 * Update Store Operational Status (Activate / Deactivate)
 */
export const updateStoreStatusServerFn = createServerFn({ method: 'POST' })
  .validator((payload: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: StoreStatusSchema,
      })
      .parse(payload)
  )
  .handler(async ({ data }): Promise<StoreSummaryDTO> => {
    const { employeeId } = await getTenantContext()
    if (!employeeId) throw new Error('UNAUTHORIZED: Active employee context required')
    const requiredPermission = data.status.isActive
      ? 'organization.store.activate'
      : 'organization.store.deactivate'
    await authorizeOperation({
      requiredPermission,
      employeeId: employeeId.toString(),
      throwOnDenied: true,
    })
    return StoresService.updateStoreStatus(data.id, data.status, employeeId)
  })

/**
 * Get Store Security Audit Trail
 */
export const getStoreAuditHistoryServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => z.string().uuid().parse(id))
  .handler(async ({ data }) => {
    const { employeeId } = await getTenantContext()
    if (!employeeId) throw new Error('UNAUTHORIZED: Active employee context required')
    await authorizeOperation({
      requiredPermission: 'organization.store.view_details',
      employeeId: employeeId.toString(),
      throwOnDenied: true,
    })
    return StoresService.getStoreAuditHistory(data)
  })
