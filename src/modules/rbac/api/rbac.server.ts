import { createServerFn } from '@tanstack/react-start'
import { prisma } from '@/lib/db/prisma'
import { RoleEntity, PermissionEntity } from '../types/rbac.types'

/**
 * Server function: Fetch all configured roles and permissions
 */
export const getRolesServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<RoleEntity[]> => {
    const roles = await prisma.role.findMany({
      include: {
        userRoles: true,
        rolePermissions: {
          include: { permission: true },
        },
      },
    })

    return roles.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      userCount: r.userRoles.length,
      permissions: r.rolePermissions.map((rp) => ({
        id: rp.permission.id,
        action: rp.permission.action,
        subject: rp.permission.subject,
      })),
    }))
  })

/**
 * Server function: Fetch all available system permissions
 */
export const getPermissionsServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<PermissionEntity[]> => {
    const permissions = await prisma.permission.findMany({
      orderBy: [{ subject: 'asc' }, { action: 'asc' }],
    })

    return permissions.map((p) => ({
      id: p.id,
      action: p.action as PermissionEntity['action'],
      subject: p.subject as PermissionEntity['subject'],
      description: p.description,
    }))
  })
