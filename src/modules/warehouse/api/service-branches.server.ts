/**
 * Central Warehouse Service Branches Server Functions (TanStack Start)
 * Feature: 005-store-warehouse-assignment
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  RequestWarehouseServiceSchema,
  ReviewWarehouseServiceSchema,
} from '../schemas/service-branches.schema'
import { WarehouseServiceBranchesService } from '../services/service-branches.service'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import type { WarehouseServiceBranchDTO } from '../types/service-branches.types'

/**
 * Request warehouse service authorization for a branch
 */
export const requestWarehouseServiceServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => RequestWarehouseServiceSchema.parse(input))
  .handler(async ({ data }): Promise<WarehouseServiceBranchDTO> => {
    const { employeeId } = await getTenantContext()
    return WarehouseServiceBranchesService.requestService(data, employeeId ?? undefined)
  })

/**
 * Review warehouse service authorization request (Approve / Reject)
 */
export const reviewWarehouseServiceServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => ReviewWarehouseServiceSchema.parse(input))
  .handler(async ({ data }): Promise<WarehouseServiceBranchDTO> => {
    const { employeeId } = await getTenantContext()
    if (!employeeId) {
      throw new Error('Authenticated employee ID is required to review service authorization')
    }
    return WarehouseServiceBranchesService.reviewService(data, employeeId)
  })

/**
 * Deactivate warehouse service authorization
 */
export const deactivateWarehouseServiceServerFn = createServerFn({ method: 'POST' })
  .validator((serviceId: unknown) => z.string().uuid().parse(serviceId))
  .handler(async ({ data }): Promise<WarehouseServiceBranchDTO> => {
    const { employeeId } = await getTenantContext()
    return WarehouseServiceBranchesService.deactivateService(data, employeeId ?? undefined)
  })

/**
 * List warehouse service authorizations
 */
export const listWarehouseServicesServerFn = createServerFn({ method: 'GET' })
  .validator((filter?: unknown) =>
    z
      .object({
        warehouseId: z.string().optional(),
        branchId: z.string().optional(),
        approvalStatus: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
      })
      .optional()
      .parse(filter)
  )
  .handler(async ({ data }): Promise<WarehouseServiceBranchDTO[]> => {
    return WarehouseServiceBranchesService.listServices(data)
  })

