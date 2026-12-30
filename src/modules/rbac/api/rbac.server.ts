import { createServerFn } from '@tanstack/react-start'
import { prisma } from '@/lib/db/prisma'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type { RoleEntity, PermissionEntity } from '../types/rbac.types'

/**
 * Server function: Fetch all configured roles and permissions
 */
export const getRolesServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<RoleEntity[]> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['security.roles.view', 'security.roles', 'security.matrix.view'],
    })
    const roles = await prisma.role.findMany({
      include: {
        assignments: {
          where: {
            status: 'ACTIVE',
            employee: { primaryBranch: { companyId: ctx.companyId } },
          },
        },
        rolePermissions: {
          include: {
            permission: {
              include: { module: true },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    })

    return roles.map((r) => ({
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
 * Server function: Fetch all available system permissions
 */
export const getPermissionsServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<PermissionEntity[]> => {
    await requireAuthenticatedContext({
      requiredPermission: ['security.permissions.view', 'security.permissions', 'security.roles.view'],
    })
    const permissions = await prisma.permission.findMany({
      include: { module: true },
      orderBy: [{ resource: 'asc' }, { action: 'asc' }],
    })

    return permissions.map((p) => ({
      id: p.id,
      key: p.key,
      moduleId: p.moduleId,
      resource: p.resource,
      action: p.action,
      displayName: p.displayName,
      description: p.description,
      sensitivity: p.sensitivity as any,
      isActive: p.isActive,
      module: p.module ? {
        id: p.module.id,
        key: p.module.key,
        name: p.module.name,
        description: p.module.description,
        icon: p.module.icon,
        routePrefix: p.module.routePrefix,
        displayOrder: p.module.displayOrder,
        isActive: p.module.isActive,
        isNavVisible: p.module.isNavVisible,
        parentModuleId: p.module.parentModuleId,
      } : undefined,
    }))
  })
