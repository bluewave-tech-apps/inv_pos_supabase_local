/**
 * Role Assignments & Scoping Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/api/assignments.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from '@/modules/warehouse/utils/warehouse-filters'
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { logSecurityEvent } from '../services/audit.server'
import { authorizeOperation } from '../services/operation-authorizer.server'
import {
  createRoleAssignmentSchema,
  revokeRoleAssignmentSchema,
} from '../schemas/assignment.schema'
import type { RoleAssignmentEntity } from '../types/rbac.types'

/**
 * Server function: Get all role assignments with optional filtering
 */
export const getRoleAssignmentsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        employeeId: z.string().optional(),
        roleId: z.string().optional(),
        status: z.string().optional(),
        scopeType: z.string().optional(),
        limit: z.number().optional().default(50),
        offset: z.number().optional().default(0),
      })
      .parse(data || {})
  )
  .handler(async ({ data }): Promise<{ assignments: RoleAssignmentEntity[]; total: number }> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['security.assignments.view', 'security.assignments'],
    })
    const safeLimit = Math.min(Math.max(Math.trunc(data.limit ?? 50), 1), 200)
    const safeOffset = Math.max(Math.trunc(data.offset ?? 0), 0)
    const where: any = {
      employee: { primaryBranch: { companyId: ctx.companyId } },
    }

    if (data.employeeId) {
      where.employeeId = BigInt(data.employeeId)
    }
    if (data.roleId) {
      where.roleId = data.roleId
    }
    if (data.status) {
      where.status = data.status
    }
    if (data.scopeType) {
      where.scopeType = data.scopeType
    }

    const [total, rows] = await Promise.all([
      prisma.employeeRoleAssignment.count({ where }),
      prisma.employeeRoleAssignment.findMany({
        where,
        take: safeLimit,
        skip: safeOffset,
        orderBy: { createdAt: 'desc' },
        include: {
          employee: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          role: {
            select: { id: true, key: true, name: true },
          },
          assignedBy: {
            select: { id: true, firstName: true, lastName: true },
          },
          scopes: {
            include: {
              branch: { select: { id: true, name: true } },
              warehouse: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ])

    const assignments: RoleAssignmentEntity[] = rows.map((a) => ({
      id: a.id,
      employeeId: a.employeeId.toString(),
      employeeName: `${a.employee.firstName} ${a.employee.lastName}`,
      roleId: a.role.id,
      roleKey: a.role.key,
      roleName: a.role.name,
      scopeType: a.scopeType as any,
      effectiveFrom: a.effectiveFrom.toISOString(),
      effectiveTo: a.effectiveTo ? a.effectiveTo.toISOString() : null,
      status: a.status as any,
      assignmentReason: a.assignmentReason,
      assignedById: a.assignedById ? a.assignedById.toString() : null,
      assignedByName: a.assignedBy
        ? `${a.assignedBy.firstName} ${a.assignedBy.lastName}`
        : null,
      scopes: a.scopes.map((s) => ({
        id: s.id.toString(),
        scopeType: s.scopeType as any,
        branchId: s.branchId ? s.branchId.toString() : null,
        branchName: s.branch?.name || null,
        warehouseId: s.warehouseId ? s.warehouseId.toString() : null,
        warehouseName: s.warehouse?.name || null,
      })),
    }))

    return { assignments, total }
  })

/**
 * Server function: Create scoped role assignment
 */
export const createRoleAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createRoleAssignmentSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'security.assignments.manage',
      isMutation: true,
    })

    const employeeId = BigInt(data.employeeId)
    const assignedById = ctx.employeeId > 0n ? ctx.employeeId : null

    if (assignedById && employeeId === assignedById) {
      throw new AuthGuardError(
        'FORBIDDEN: You cannot assign roles to yourself.',
        403,
        'FORBIDDEN',
      )
    }

    const [targetEmployee, targetRole] = await Promise.all([
      prisma.employee.findFirst({
        where: {
          id: employeeId,
          primaryBranch: { companyId: ctx.companyId },
        },
        select: { id: true },
      }),
      prisma.role.findUnique({
        where: { id: data.roleId },
        select: { id: true, key: true, isSystemProtected: true, isActive: true },
      }),
    ])

    if (!targetEmployee) {
      throw new AuthGuardError(
        'FORBIDDEN: Target employee not found in your company.',
        403,
        'FORBIDDEN',
      )
    }
    if (!targetRole || !targetRole.isActive) {
      throw new Error('Target role not found or inactive.')
    }

    if (targetRole.key === 'super_admin' || targetRole.isSystemProtected) {
      await requireAuthenticatedContext({
        requireSuperAdmin: true,
        isMutation: true,
      })
    }

    if (data.scopeType === 'BRANCH' && data.targetBranchIds?.length) {
      const branchIds = data.targetBranchIds.map((bid) => BigInt(bid))
      const validCount = await prisma.branch.count({
        where: { id: { in: branchIds }, companyId: ctx.companyId },
      })
      if (validCount !== branchIds.length) {
        throw new AuthGuardError(
          'FORBIDDEN: One or more target branches do not belong to your company.',
          403,
          'FORBIDDEN',
        )
      }
    }

    if (data.scopeType === 'WAREHOUSE' && data.targetWarehouseIds?.length) {
      const warehouseIds = data.targetWarehouseIds.map((wid) => BigInt(wid))
      const validCount = await prisma.warehouse.count({
        where: {
          id: { in: warehouseIds },
          branch: { companyId: ctx.companyId },
        },
      })
      if (validCount !== warehouseIds.length) {
        throw new AuthGuardError(
          'FORBIDDEN: One or more target warehouses do not belong to your company.',
          403,
          'FORBIDDEN',
        )
      }
    }

    const assignment = await prisma.$transaction(async (tx) => {
      const created = await tx.employeeRoleAssignment.create({
        data: {
          employeeId,
          roleId: data.roleId,
          scopeType: data.scopeType,
          effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : new Date(),
          effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null,
          assignmentReason: data.assignmentReason || null,
          assignedById,
          status: 'ACTIVE',
        },
      })

      if (data.scopeType === 'BRANCH' && data.targetBranchIds) {
        for (const bid of data.targetBranchIds) {
          await tx.assignmentScope.create({
            data: {
              assignmentId: created.id,
              scopeType: 'BRANCH',
              branchId: BigInt(bid),
            },
          })
        }
      } else if (data.scopeType === 'WAREHOUSE' && data.targetWarehouseIds) {
        for (const wid of data.targetWarehouseIds) {
          await tx.assignmentScope.create({
            data: {
              assignmentId: created.id,
              scopeType: 'WAREHOUSE',
              warehouseId: BigInt(wid),
            },
          })
        }
      }

      return created
    })

    await logSecurityEvent({
      eventType: 'ROLE_ASSIGNED',
      targetEntityType: 'ASSIGNMENT',
      targetEntityId: assignment.id,
      targetEmployeeId: employeeId,
      newValues: {
        roleId: data.roleId,
        scopeType: data.scopeType,
        effectiveFrom: data.effectiveFrom,
      },
      reason: data.assignmentReason || 'Assigned via security management console',
    })

    return {
      success: true,
      message: 'Role assignment created successfully',
      assignmentId: assignment.id,
    }
  })

/**
 * Server function: Revoke scoped role assignment
 */
export const revokeRoleAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => revokeRoleAssignmentSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'security.assignments.manage',
      isMutation: true,
    })

    const existing = await prisma.employeeRoleAssignment.findFirst({
      where: {
        id: data.assignmentId,
        employee: { primaryBranch: { companyId: ctx.companyId } },
      },
      include: { role: true },
    })

    if (!existing) {
      return { success: false, message: 'Role assignment not found' }
    }

    if (ctx.employeeId > 0n && existing.employeeId === ctx.employeeId) {
      throw new AuthGuardError(
        'FORBIDDEN: You cannot revoke your own role assignment.',
        403,
        'FORBIDDEN',
      )
    }

    if (existing.role.key === 'super_admin' || existing.role.isSystemProtected) {
      await requireAuthenticatedContext({
        requireSuperAdmin: true,
        isMutation: true,
      })
    }

    if (existing.role.key === 'super_admin' && existing.status === 'ACTIVE') {
      const activeSuperAdminCount = await prisma.employeeRoleAssignment.count({
        where: {
          status: 'ACTIVE',
          role: { key: 'super_admin' },
          employee: { primaryBranch: { companyId: ctx.companyId } },
        },
      })
      if (activeSuperAdminCount <= 1) {
        return {
          success: false,
          message: 'Cannot revoke the last active Super Administrator assignment.',
        }
      }
    }

    await prisma.employeeRoleAssignment.update({
      where: { id: data.assignmentId },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
        revokedById: ctx.employeeId > 0n ? ctx.employeeId : null,
        revocationReason: data.revocationReason,
      },
    })

    await logSecurityEvent({
      eventType: 'ROLE_ASSIGNMENT_REVOKED',
      targetEntityType: 'ASSIGNMENT',
      targetEntityId: data.assignmentId,
      targetEmployeeId: existing.employeeId,
      reason: data.revocationReason,
    })

    return {
      success: true,
      message: 'Role assignment revoked successfully',
    }
  })

/**
 * Server function: Get active branches and warehouses for scope selection
 */
export const getScopeTargetsServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['security.assignments.view', 'security.assignments.manage', 'security.overrides.view', 'security.overrides.manage'],
    })

    const [branches, warehouses] = await Promise.all([
      prisma.branch.findMany({
        where: { isActive: true, companyId: ctx.companyId },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      prisma.warehouse.findMany({
        where: {
          ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
          branch: { companyId: ctx.companyId },
        },
        select: { id: true, name: true, branchId: true },
        orderBy: { name: 'asc' },
      }),
    ])

    return {
      branches: branches.map((b) => ({ id: b.id.toString(), name: b.name })),
      warehouses: warehouses.map((w) => ({
        id: w.id.toString(),
        name: w.name,
        branchId: w.branchId ? w.branchId.toString() : null,
      })),
    }
  })
