/**
 * User Permission Overrides Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/api/overrides.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { logSecurityEvent } from '../services/audit.server'
import { authorizeOperation } from '../services/operation-authorizer.server'
import {
  createPermissionOverrideSchema,
  revokePermissionOverrideSchema,
  evaluateEffectivePermission,
} from '../schemas/override.schema'
import type {
  PermissionOverrideEntity,
  EmployeeAuthorizationSummary,
} from '../types/rbac.types'

/**
 * Server function: Get list of user permission overrides with filtering
 */
export const getOverridesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        employeeId: z.string().optional(),
        permissionId: z.string().optional(),
        effect: z.enum(['GRANT', 'DENY']).optional(),
        status: z.enum(['ACTIVE', 'REVOKED', 'EXPIRED']).optional(),
        limit: z.number().optional().default(50),
        offset: z.number().optional().default(0),
      })
      .parse(data || {})
  )
  .handler(async ({ data }): Promise<{ overrides: PermissionOverrideEntity[]; total: number }> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['security.overrides.view', 'security.overrides'],
    })
    const safeLimit = Math.min(Math.max(Math.trunc(data.limit ?? 50), 1), 200)
    const safeOffset = Math.max(Math.trunc(data.offset ?? 0), 0)
    const where: any = {
      employee: { primaryBranch: { companyId: ctx.companyId } },
    }

    if (data.employeeId) {
      where.employeeId = BigInt(data.employeeId)
    }
    if (data.permissionId) {
      where.permissionId = data.permissionId
    }
    if (data.effect) {
      where.effect = data.effect
    }
    if (data.status) {
      where.status = data.status
    }

    const [total, rows] = await Promise.all([
      prisma.userPermissionOverride.count({ where }),
      prisma.userPermissionOverride.findMany({
        where,
        take: safeLimit,
        skip: safeOffset,
        orderBy: { createdAt: 'desc' },
        include: {
          employee: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          permission: {
            select: { id: true, key: true, displayName: true, sensitivity: true },
          },
          branch: { select: { id: true, name: true } },
          warehouse: { select: { id: true, name: true } },
          createdBy: { select: { id: true, firstName: true, lastName: true } },
          revokedBy: { select: { id: true, firstName: true, lastName: true } },
        },
      }),
    ])

    const now = new Date()
    const overrides: PermissionOverrideEntity[] = rows.map((r) => {
      let computedStatus = r.status as any
      if (r.status === 'ACTIVE' && r.effectiveTo && r.effectiveTo < now) {
        computedStatus = 'EXPIRED'
      }

      return {
        id: r.id,
        employeeId: r.employeeId.toString(),
        employeeName: `${r.employee.firstName} ${r.employee.lastName}`,
        permissionId: r.permission.id,
        permissionKey: r.permission.key,
        effect: r.effect as any,
        scopeType: (r.scopeType as any) || 'COMPANY',
        branchId: r.branchId ? r.branchId.toString() : null,
        branchName: r.branch?.name || null,
        warehouseId: r.warehouseId ? r.warehouseId.toString() : null,
        warehouseName: r.warehouse?.name || null,
        effectiveFrom: r.effectiveFrom.toISOString(),
        effectiveTo: r.effectiveTo ? r.effectiveTo.toISOString() : null,
        status: computedStatus,
        reason: r.reason,
        createdById: r.createdById.toString(),
        createdByName: `${r.createdBy.firstName} ${r.createdBy.lastName}`,
      }
    })

    return { overrides, total }
  })

/**
 * Server function: Create a new individual user permission override
 */
export const createPermissionOverrideServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createPermissionOverrideSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'security.overrides.manage',
      isMutation: true,
    })
    const employeeId = BigInt(data.employeeId)

    if (ctx.employeeId > 0n && employeeId === ctx.employeeId) {
      throw new AuthGuardError(
        'FORBIDDEN: You cannot create permission overrides for yourself.',
        403,
        'FORBIDDEN',
      )
    }

    const [employee, permission] = await Promise.all([
      prisma.employee.findFirst({
        where: {
          id: employeeId,
          primaryBranch: { companyId: ctx.companyId },
        },
      }),
      prisma.permission.findUnique({ where: { id: data.permissionId } }),
    ])

    if (!employee) {
      throw new AuthGuardError(
        `FORBIDDEN: Employee ID ${data.employeeId} not found in your company`,
        403,
        'FORBIDDEN',
      )
    }
    if (!permission) {
      throw new Error(`Permission ID ${data.permissionId} not found`)
    }

    if (data.effect === 'GRANT') {
      const isPrivilegedPermission =
        permission.key === 'system.super_admin' ||
        permission.key === '*' ||
        permission.sensitivity === 'CRITICAL' ||
        permission.sensitivity === 'ELEVATED'

      if (isPrivilegedPermission) {
        await requireAuthenticatedContext({
          requireSuperAdmin: true,
          isMutation: true,
        })
      } else if (ctx.employeeId > 0n) {
        const actorHasPerm = await authorizeOperation({
          requiredPermission: permission.key,
          employeeId: ctx.employeeId.toString(),
          authUserId: ctx.authUserId,
          throwOnDenied: false,
        })
        if (!actorHasPerm.allowed) {
          throw new AuthGuardError(
            `FORBIDDEN: You cannot grant permission '${permission.key}' that you do not hold.`,
            403,
            'FORBIDDEN',
          )
        }
      }
    }

    // Super Admin Inviolability: Prohibit creating a DENY override on a Super Administrator
    if (data.effect === 'DENY') {
      const isTargetSuperAdmin = await prisma.employeeRoleAssignment.findFirst({
        where: {
          employeeId,
          status: 'ACTIVE',
          role: { key: 'super_admin' },
        },
      })
      if (isTargetSuperAdmin) {
        throw new Error('Cannot create a DENY permission override against a Super Administrator.')
      }
    }

    const createdById = ctx.employeeId > 0n ? ctx.employeeId : employeeId

    const override = await prisma.userPermissionOverride.create({
      data: {
        employeeId,
        permissionId: data.permissionId,
        effect: data.effect,
        scopeType: data.scopeType,
        branchId: data.branchId ? BigInt(data.branchId) : null,
        warehouseId: data.warehouseId ? BigInt(data.warehouseId) : null,
        effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : new Date(),
        effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null,
        reason: data.reason,
        createdById,
      },
    })

    await logSecurityEvent({
      eventType: 'PERMISSION_OVERRIDE_CREATED',
      targetEntityType: 'OVERRIDE',
      targetEntityId: override.id,
      targetEmployeeId: employeeId,
      newValues: {
        permissionKey: permission.key,
        effect: data.effect,
        scopeType: data.scopeType,
        branchId: data.branchId,
        warehouseId: data.warehouseId,
      },
      reason: data.reason,
    })

    return {
      success: true,
      message: `Permission ${data.effect} override created for ${permission.key}`,
      overrideId: override.id,
    }
  })

/**
 * Server function: Revoke an existing permission override
 */
export const revokePermissionOverrideServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => revokePermissionOverrideSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'security.overrides.manage',
      isMutation: true,
    })

    const existing = await prisma.userPermissionOverride.findFirst({
      where: {
        id: data.overrideId,
        employee: { primaryBranch: { companyId: ctx.companyId } },
      },
      include: { permission: true },
    })

    if (!existing) {
      return { success: false, message: 'Permission override not found' }
    }

    if (ctx.employeeId > 0n && existing.employeeId === ctx.employeeId) {
      throw new AuthGuardError(
        'FORBIDDEN: You cannot revoke your own permission overrides.',
        403,
        'FORBIDDEN',
      )
    }

    await prisma.userPermissionOverride.update({
      where: { id: data.overrideId },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
        revokedById: ctx.employeeId > 0n ? ctx.employeeId : undefined,
        revocationReason: data.revocationReason,
      },
    })

    await logSecurityEvent({
      eventType: 'PERMISSION_OVERRIDE_REVOKED',
      targetEntityType: 'OVERRIDE',
      targetEntityId: data.overrideId,
      targetEmployeeId: existing.employeeId,
      reason: data.revocationReason,
    })

    return {
      success: true,
      message: 'Permission override revoked successfully',
    }
  })

/**
 * Server function: Get full authorization diagnosis profile for an employee
 */
export const getEmployeeAuthorizationTraceServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        employeeId: z.string().min(1, 'Employee ID is required'),
      })
      .parse(data || {})
  )
  .handler(async ({ data }): Promise<EmployeeAuthorizationSummary> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['security.overrides.view', 'security.assignments.view'],
    })
    const employeeId = BigInt(data.employeeId)

    const [employee, assignments, overrides, allPermissions, allScreens] = await Promise.all([
      prisma.employee.findFirst({
        where: {
          id: employeeId,
          primaryBranch: { companyId: ctx.companyId },
        },
        include: {
          primaryBranch: true,
          department: true,
        },
      }),
      prisma.employeeRoleAssignment.findMany({
        where: { employeeId, status: 'ACTIVE' },
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
          scopes: {
            include: { branch: true, warehouse: true },
          },
        },
      }),
      prisma.userPermissionOverride.findMany({
        where: { employeeId, status: 'ACTIVE' },
        include: {
          permission: true,
          branch: true,
          warehouse: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.permission.findMany({
        where: { isActive: true },
        select: { id: true, key: true, displayName: true, sensitivity: true },
      }),
      prisma.screen.findMany({
        where: { isActive: true },
        select: { key: true, routePath: true, requiredPermissionKey: true },
      }),
    ])

    if (!employee) {
      throw new Error(`Employee with ID ${data.employeeId} not found`)
    }

    // Role-granted permissions set
    const rolePermissionKeys = new Set<string>()
    const activeRoles: Array<{
      roleId: string
      roleKey: string
      roleName: string
      scopeType: any
      targetNames: string[]
    }> = []

    for (const a of assignments) {
      const targetNames = a.scopes.map((s) => s.branch?.name || s.warehouse?.name || 'Target')
      activeRoles.push({
        roleId: a.role.id,
        roleKey: a.role.key,
        roleName: a.role.name,
        scopeType: a.scopeType as any,
        targetNames,
      })

      for (const rp of a.role.rolePermissions) {
        rolePermissionKeys.add(rp.permission.key)
      }
    }

    // Check if target employee is Super Administrator
    const isTargetSuperAdmin =
      activeRoles.some((r) => r.roleKey === 'super_admin') ||
      rolePermissionKeys.has('*') ||
      rolePermissionKeys.has('system.super_admin')

    // Evaluate each permission using evaluateEffectivePermission
    const effectivePermissionKeys: string[] = []
    const overrideEntities = overrides.map((o) => ({
      permissionKey: o.permission.key,
      effect: o.effect as 'GRANT' | 'DENY',
      status: o.status as 'ACTIVE' | 'REVOKED',
      scopeType: o.scopeType as any,
      branchId: o.branchId ? o.branchId.toString() : null,
      warehouseId: o.warehouseId ? o.warehouseId.toString() : null,
      effectiveFrom: o.effectiveFrom,
      effectiveTo: o.effectiveTo,
    }))

    for (const perm of allPermissions) {
      const check = evaluateEffectivePermission({
        targetPermission: perm.key,
        roleGrantedPermissions: Array.from(rolePermissionKeys),
        overrides: overrideEntities,
        isSuperAdmin: isTargetSuperAdmin,
      })
      if (check.allowed) {
        effectivePermissionKeys.push(perm.key)
      }
    }

    if (isTargetSuperAdmin) {
      if (!effectivePermissionKeys.includes('*')) effectivePermissionKeys.push('*')
      if (!effectivePermissionKeys.includes('system.super_admin')) effectivePermissionKeys.push('system.super_admin')
    }

    // Accessible screens
    const accessibleScreens = isTargetSuperAdmin
      ? allScreens.map((s) => s.key)
      : allScreens
          .filter((s) => effectivePermissionKeys.includes(s.requiredPermissionKey) || effectivePermissionKeys.includes('*'))
          .map((s) => s.key)

    // Accessible modules (from permission prefixes)
    const accessibleModules = Array.from(
      new Set(effectivePermissionKeys.map((p) => p.split('.')[0]))
    )

    return {
      employeeId: employee.id.toString(),
      authUserId: employee.authUserId,
      email: employee.email,
      fullName: `${employee.firstName} ${employee.lastName}`,
      status: employee.status,
      primaryBranchId: employee.primaryBranchId ? employee.primaryBranchId.toString() : null,
      roles: activeRoles,
      effectivePermissions: effectivePermissionKeys,
      overrides: overrides
        .filter((o) => o.status === 'ACTIVE')
        .map((o) => ({
          id: o.id,
          permissionKey: o.permission.key,
          effect: o.effect as any,
          reason: o.reason,
          expiresAt: o.effectiveTo ? o.effectiveTo.toISOString() : null,
        })),
      accessibleScreens,
      accessibleModules,
    }
  })
