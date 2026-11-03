/**
 * Store-Warehouse Assignment Server Functions (TanStack Start)
 * Feature: 005-store-warehouse-assignment
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  AssignWarehouseSchema,
  UpdateAssignmentCapabilitiesSchema,
  SetDefaultSourcesSchema,
  ReviewAssignmentSchema,
} from '../schemas/store-warehouse.schema'
import { StoreWarehousesService } from '../services/store-warehouses.service'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import type { StoreWarehouseAssignmentDTO } from '../types/store-warehouse.types'

/**
 * Get all warehouse assignments for a specific store
 */
export const getStoreWarehousesServerFn = createServerFn({ method: 'GET' })
  .validator((storeId: unknown) => z.string().uuid().parse(storeId))
  .handler(async ({ data }): Promise<StoreWarehouseAssignmentDTO[]> => {
    return StoreWarehousesService.getStoreWarehouses(data)
  })

/**
 * Assign warehouse to store
 */
export const assignWarehouseServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => AssignWarehouseSchema.parse(input))
  .handler(async ({ data }): Promise<StoreWarehouseAssignmentDTO> => {
    const { employeeId } = await getTenantContext()
    return StoreWarehousesService.assignWarehouse(data, employeeId ?? undefined)
  })

/**
 * Update assignment capabilities & priority
 */
export const updateAssignmentCapabilitiesServerFn = createServerFn({ method: 'POST' })
  .validator((payload: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        data: UpdateAssignmentCapabilitiesSchema,
      })
      .parse(payload)
  )
  .handler(async ({ data }): Promise<StoreWarehouseAssignmentDTO> => {
    const { employeeId } = await getTenantContext()
    return StoreWarehousesService.updateAssignmentCapabilities(
      data.id,
      data.data,
      employeeId ?? undefined
    )
  })

/**
 * Deactivate warehouse assignment
 */
export const deactivateAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator((id: unknown) => z.string().uuid().parse(id))
  .handler(async ({ data }): Promise<StoreWarehouseAssignmentDTO> => {
    const { employeeId } = await getTenantContext()
    return StoreWarehousesService.deactivateAssignment(data, employeeId ?? undefined)
  })

/**
 * Atomically set default operational sources (User Story 3)
 */
export const setDefaultSourcesServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => SetDefaultSourcesSchema.parse(input))
  .handler(async ({ data }): Promise<void> => {
    const { employeeId } = await getTenantContext()
    return StoreWarehousesService.setDefaultSources(data, employeeId ?? undefined)
  })

/**
 * Review assignment request (User Story 4)
 */
export const reviewAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => ReviewAssignmentSchema.parse(input))
  .handler(async ({ data }): Promise<StoreWarehouseAssignmentDTO> => {
    const { employeeId } = await getTenantContext()
    if (!employeeId) {
      throw new Error('Authenticated employee ID is required to review warehouse assignments')
    }
    return StoreWarehousesService.reviewAssignment(data, employeeId)
  })

/**
 * Get pending assignments awaiting approval
 */
export const getPendingApprovalsServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<StoreWarehouseAssignmentDTO[]> => {
    return StoreWarehousesService.getPendingApprovals()
  })

