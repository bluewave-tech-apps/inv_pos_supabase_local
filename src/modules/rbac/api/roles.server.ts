/**
 * Roles & Permission Matrix Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/api/roles.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { logSecurityEvent } from '../services/audit.server'
import { authorizeOperation } from '../services/operation-authorizer.server'
import type { RoleEntity } from '../types/rbac.types'

/**
 * Server function: Get all roles with granted permission IDs and staff counts
 */
export const getRolesServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<RoleEntity[]> => {
    await requireAuthenticatedContext()

    const rows = await prisma.role.findMany({
      orderBy: [{ roleType: 'asc' }, { name: 'asc' }],
      include: {
        assignments: {
          where: { status: 'ACTIVE' },
          select: { id: true },
        },
        rolePermissions: {
          include: {
            permission: true,
          },
        },
      },
    })

    return rows.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      roleType: r.roleType as RoleEntity['roleType'],
      isSystemProtected: r.isSystemProtected,
      isActive: r.isActive,
      userCount: r.assignments.length,
      permissions: r.rolePermissions.map((rp) => ({
        id: rp.permission.id,
        key: rp.permission.key,
        moduleId: rp.permission.moduleId,
        resource: rp.permission.resource,
        action: rp.permission.action,
        displayName: rp.permission.displayName,
        description: rp.permission.description,
        sensitivity: rp.permission.sensitivity as any,
        isActive: rp.permission.isActive,
      })),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }))
  })

/**
 * Server function: Get single role details with assigned staff members
 */
export const getRoleDetailServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ roleId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'security.roles.view',
    })

    const role = await prisma.role.findUnique({
      where: { id: data.roleId },
      include: {
        rolePermissions: {
          include: { permission: { include: { module: true } } },
        },
        assignments: {
          where: {
            status: 'ACTIVE',
            employee: { primaryBranch: { companyId: ctx.companyId } },
          },
          include: {
            employee: {
              include: {
                primaryBranch: { select: { name: true } },
              },
            },
            scopes: {
              include: {
                branch: { select: { name: true } },
                warehouse: { select: { name: true } },
              },
            },
          },
        },
      },
    })

    if (!role) return null

    return {
      id: role.id,
      key: role.key,
      name: role.name,
      description: role.description,
      roleType: role.roleType,
      isSystemProtected: role.isSystemProtected,
      isActive: role.isActive,
      createdAt: role.createdAt.toISOString(),
      updatedAt: role.updatedAt.toISOString(),
      permissions: role.rolePermissions.map((rp) => ({
        id: rp.permission.id,
        key: rp.permission.key,
        displayName: rp.permission.displayName,
        moduleKey: rp.permission.module.key,
        moduleName: rp.permission.module.name,
        sensitivity: rp.permission.sensitivity,
      })),
      assignedStaff: role.assignments.map((ra) => ({
        assignmentId: ra.id,
        employeeId: ra.employee.id.toString(),
        employeeName: `${ra.employee.firstName} ${ra.employee.lastName}`,
        email: ra.employee.email,
        branchName: ra.employee.primaryBranch.name,
        scopeType: ra.scopeType,
        effectiveFrom: ra.effectiveFrom.toISOString(),
      })),
    }
  })

/**
 * Server function: Bulk update Role Permission Matrix atomically
 */
export const updateRoleMatrixServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        roleId: z.string().uuid(),
        permissionIdsToAdd: z.array(z.string().uuid()).default([]),
        permissionIdsToRemove: z.array(z.string().uuid()).default([]),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'security.matrix.update',
      isMutation: true,
    })

    const role = await prisma.role.findUnique({
      where: { id: data.roleId },
    })

    if (!role) {
      return { success: false, message: 'Role not found' }
    }

    if (role.key === 'super_admin' && data.permissionIdsToRemove.length > 0) {
      return {
        success: false,
        message: 'Super Administrator permissions are locked and cannot be revoked.',
      }
    }

    const isActorSuperAdmin =
      ctx.userType === 'system_admin' ||
      (ctx.employeeId > 0n &&
        Boolean(
          await prisma.employeeRoleAssignment.findFirst({
            where: {
              employeeId: ctx.employeeId,
              status: 'ACTIVE',
              role: { key: 'super_admin', isActive: true },
            },
            select: { id: true },
          }),
        ))

    if (!isActorSuperAdmin) {
      if (role.key === 'super_admin' || role.isSystemProtected) {
        throw new AuthGuardError(
          'FORBIDDEN: Only a Super Administrator can modify protected system roles.',
          403,
          'FORBIDDEN',
        )
      }

      if (ctx.employeeId > 0n) {
        const selfAssignedToRole = await prisma.employeeRoleAssignment.findFirst({
          where: {
            employeeId: ctx.employeeId,
            roleId: role.id,
            status: 'ACTIVE',
          },
          select: { id: true },
        })
        if (selfAssignedToRole) {
          throw new AuthGuardError(
            'FORBIDDEN: You cannot modify permissions of a role assigned to yourself.',
            403,
            'FORBIDDEN',
          )
        }
      }

      if (data.permissionIdsToAdd.length > 0) {
        const permsToAdd = await prisma.permission.findMany({
          where: { id: { in: data.permissionIdsToAdd } },
          select: { id: true, key: true, sensitivity: true },
        })
        for (const perm of permsToAdd) {
          if (
            perm.key === 'system.super_admin' ||
            perm.key === '*' ||
            perm.sensitivity === 'CRITICAL'
          ) {
            throw new AuthGuardError(
              `FORBIDDEN: Only a Super Administrator can assign permission '${perm.key}'.`,
              403,
              'FORBIDDEN',
            )
          }
          if (ctx.employeeId > 0n) {
            const actorHolds = await authorizeOperation({
              requiredPermission: perm.key,
              employeeId: ctx.employeeId.toString(),
              authUserId: ctx.authUserId,
              throwOnDenied: false,
            })
            if (!actorHolds.allowed) {
              throw new AuthGuardError(
                `FORBIDDEN: You cannot add permission '${perm.key}' that you do not hold.`,
                403,
                'FORBIDDEN',
              )
            }
          }
        }
      }
    }

    await prisma.$transaction(async (tx) => {
      // 1. Remove permissions
      if (data.permissionIdsToRemove.length > 0) {
        await tx.rolePermission.deleteMany({
          where: {
            roleId: data.roleId,
            permissionId: { in: data.permissionIdsToRemove },
          },
        })
      }

      // 2. Add permissions
      for (const permId of data.permissionIdsToAdd) {
        await tx.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: data.roleId,
              permissionId: permId,
            },
          },
          update: {},
          create: {
            roleId: data.roleId,
            permissionId: permId,
          },
        })
      }
    })

    await logSecurityEvent({
      eventType: 'ROLE_PERMISSIONS_UPDATED',
      targetEntityType: 'ROLE',
      targetEntityId: role.key,
      newValues: {
        addedCount: data.permissionIdsToAdd.length,
        removedCount: data.permissionIdsToRemove.length,
      },
      reason: 'Role Permission Matrix modified via administrative console',
    })

    return {
      success: true,
      message: `Permissions updated for role ${role.name}`,
    }
  })

/**
 * Server function: Clone/Duplicate an existing role with all its permissions
 */
export const duplicateRoleServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        sourceRoleId: z.string().uuid(),
        newKey: z.string().min(2).max(60),
        newName: z.string().min(2).max(100),
        newDescription: z.string().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'security.roles.manage',
      isMutation: true,
    })

    const sourceRole = await prisma.role.findUnique({
      where: { id: data.sourceRoleId },
      include: {
        rolePermissions: { include: { permission: true } },
      },
    })

    if (!sourceRole) {
      return { success: false, message: 'Source role not found' }
    }

    if (sourceRole.key === 'super_admin' || sourceRole.isSystemProtected) {
      await requireAuthenticatedContext({
        requireSuperAdmin: true,
        isMutation: true,
      })
    }

    const cleanKey = data.newKey.toLowerCase().replace(/[^a-z0-9_]/g, '_')

    const isActorSuperAdmin =
      ctx.userType === 'system_admin' ||
      (ctx.employeeId > 0n &&
        Boolean(
          await prisma.employeeRoleAssignment.findFirst({
            where: {
              employeeId: ctx.employeeId,
              status: 'ACTIVE',
              role: { key: 'super_admin', isActive: true },
            },
            select: { id: true },
          }),
        ))

    if (!isActorSuperAdmin) {
      for (const rp of sourceRole.rolePermissions) {
        if (rp.permission.key === 'system.super_admin' || rp.permission.key === '*') {
          throw new AuthGuardError(
            'FORBIDDEN: Cannot duplicate super administrator privileges.',
            403,
            'FORBIDDEN',
          )
        }
      }
    }

    // Create new role
    const newRole = await prisma.role.create({
      data: {
        key: cleanKey,
        name: data.newName,
        description: data.newDescription || `Cloned from ${sourceRole.name}`,
        roleType: 'BUSINESS',
        isSystemProtected: false,
        isActive: true,
      },
    })

    // Copy permissions
    for (const rp of sourceRole.rolePermissions) {
      await prisma.rolePermission.create({
        data: {
          roleId: newRole.id,
          permissionId: rp.permissionId,
        },
      })
    }

    await logSecurityEvent({
      eventType: 'ROLE_DUPLICATED',
      targetEntityType: 'ROLE',
      targetEntityId: newRole.key,
      reason: `Duplicated from role ${sourceRole.key}`,
    })

    return {
      success: true,
      message: `Role ${newRole.name} created successfully with ${sourceRole.rolePermissions.length} permissions`,
      roleId: newRole.id,
    }
  })

/**
 * Server function: Deactivate a role with Last Active Super Admin protection
 */
export const deactivateRoleServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        roleId: z.string().uuid(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({
      requiredPermission: 'security.roles.manage',
      isMutation: true,
    })

    const role = await prisma.role.findUnique({
      where: { id: data.roleId },
    })

    if (!role) {
      return { success: false, message: 'Role not found' }
    }

    // LAST ACTIVE SUPER ADMIN PROTECTION GATE
    if (role.key === 'super_admin' || role.isSystemProtected) {
      return {
        success: false,
        message: 'Protected system roles cannot be deactivated or deleted.',
      }
    }

    await prisma.role.update({
      where: { id: data.roleId },
      data: { isActive: false },
    })

    await logSecurityEvent({
      eventType: 'ROLE_DEACTIVATED',
      targetEntityType: 'ROLE',
      targetEntityId: role.key,
      reason: `Role ${role.name} deactivated`,
    })

    return {
      success: true,
      message: `Role ${role.name} has been deactivated.`,
    }
  })

