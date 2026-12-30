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
import { prisma } from '@/lib/db/prisma'
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type { WarehouseServiceBranchDTO } from '../types/service-branches.types'

/**
 * Request warehouse service authorization for a branch
 */
export const requestWarehouseServiceServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => RequestWarehouseServiceSchema.parse(input))
  .handler(async ({ data }): Promise<WarehouseServiceBranchDTO> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'warehouse.topology.update',
      isMutation: true,
    })
    return WarehouseServiceBranchesService.requestService(data, ctx.employeeId)
  })

/**
 * Review warehouse service authorization request (Approve / Reject)
 */
export const reviewWarehouseServiceServerFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => ReviewWarehouseServiceSchema.parse(input))
  .handler(async ({ data }): Promise<WarehouseServiceBranchDTO> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'warehouse.topology.update',
      isMutation: true,
    })
    if (!ctx.employeeId || ctx.employeeId <= 0n) {
      throw new AuthGuardError('Authenticated employee ID is required to review service authorization', 403)
    }
    return WarehouseServiceBranchesService.reviewService(data, ctx.employeeId)
  })

/**
 * Deactivate warehouse service authorization
 */
export const deactivateWarehouseServiceServerFn = createServerFn({ method: 'POST' })
  .validator((serviceId: unknown) => z.string().uuid().parse(serviceId))
  .handler(async ({ data }): Promise<WarehouseServiceBranchDTO> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'warehouse.topology.update',
      isMutation: true,
    })
    return WarehouseServiceBranchesService.deactivateService(data, ctx.employeeId)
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
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['warehouse.topology.view', 'warehouse.locations.view'],
    })
    if (data?.warehouseId) {
      const wh = await prisma.warehouse.findFirst({
        where: { id: BigInt(data.warehouseId), branch: { companyId: ctx.companyId } },
        select: { id: true },
      })
      if (!wh) {
        throw new AuthGuardError('FORBIDDEN: Warehouse not found in your company.', 403, 'FORBIDDEN')
      }
    }
    if (data?.branchId) {
      const br = await prisma.branch.findFirst({
        where: { id: BigInt(data.branchId), companyId: ctx.companyId },
        select: { id: true },
      })
      if (!br) {
        throw new AuthGuardError('FORBIDDEN: Branch not found in your company.', 403, 'FORBIDDEN')
      }
    }
    const all = await WarehouseServiceBranchesService.listServices(data)
    const companyBranches = await prisma.branch.findMany({
      where: { companyId: ctx.companyId },
      select: { id: true },
    })
    const allowedBranchIds = new Set(companyBranches.map((b) => b.id.toString()))
    return all.filter((item) => allowedBranchIds.has(String(item.branchId)))
  })

