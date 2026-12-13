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
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type {
  AssignableWarehouseOptionDTO,
  StoreWarehouseAssignmentDTO,
} from '../types/store-warehouse.types'

/**
 * List active non-deleted warehouses eligible for store assignment
 */
export const listAssignableWarehousesServerFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AssignableWarehouseOptionDTO[]> => {
    await requireAuthenticatedContext({
      requiredPermission: [
        'organization.store.assign_warehouse',
        'organization.store.view_warehouses',
        'warehouses.warehouse.view',
      ],
    })
    return StoreWarehousesService.listAssignableWarehouses()
  }
)

/**
 * Get all warehouse assignments for a specific store
 */
export const getStoreWarehousesServerFn = createServerFn({ method: 'GET' })
  .validator((storeId: unknown) => z.string().uuid().parse(storeId))
  .handler(async ({ data }): Promise<StoreWarehouseAssignmentDTO[]> => {
    await requireAuthenticatedContext({
      requiredPermission: [
        'organization.store.view_warehouses',
        'organization.store.view_details',
        'organization.store.view',
      ],
    })
    return StoreWarehousesService.getStoreWarehouses(data)
  })

/**
 * Assign warehouse to store
 */
export const assignWarehouseServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => AssignWarehouseSchema.parse(input))
  .handler(async ({ data }): Promise<StoreWarehouseAssignmentDTO> => {
    const auth = await requireAuthenticatedContext({
      requiredPermission: 'organization.store.assign_warehouse',
    })
    return StoreWarehousesService.assignWarehouse(data, auth.employeeId)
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
    const auth = await requireAuthenticatedContext({
      requiredPermission: [
        'organization.store.update_assignment',
        'organization.store.manage_priorities',
      ],
    })
    return StoreWarehousesService.updateAssignmentCapabilities(
      data.id,
      data.data,
      auth.employeeId
    )
  })

/**
 * Deactivate warehouse assignment
 */
export const deactivateAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator((id: unknown) => z.string().uuid().parse(id))
  .handler(async ({ data }): Promise<StoreWarehouseAssignmentDTO> => {
    const auth = await requireAuthenticatedContext({
      requiredPermission: 'organization.store.deactivate_assignment',
    })
    return StoreWarehousesService.deactivateAssignment(data, auth.employeeId)
  })

/**
 * Atomically set default operational sources (User Story 3)
 */
export const setDefaultSourcesServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => SetDefaultSourcesSchema.parse(input))
  .handler(async ({ data }): Promise<void> => {
    const auth = await requireAuthenticatedContext({
      requiredPermission: 'organization.store.manage_sources',
    })
    return StoreWarehousesService.setDefaultSources(data, auth.employeeId)
  })

/**
 * Review assignment request (User Story 4)
 */
export const reviewAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => ReviewAssignmentSchema.parse(input))
  .handler(async ({ data }): Promise<StoreWarehouseAssignmentDTO> => {
    const auth = await requireAuthenticatedContext({
      requiredPermission:
        data.action === 'APPROVE'
          ? 'organization.store.approve_assignment'
          : 'organization.store.reject_assignment',
    })
    return StoreWarehousesService.reviewAssignment(data, auth.employeeId)
  })

/**
 * Get pending assignments awaiting approval
 */
export const getPendingApprovalsServerFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<StoreWarehouseAssignmentDTO[]> => {
    await requireAuthenticatedContext({
      requiredPermission: [
        'organization.store.approve_assignment',
        'organization.store.reject_assignment',
      ],
    })
    return StoreWarehousesService.getPendingApprovals()
  }
)

