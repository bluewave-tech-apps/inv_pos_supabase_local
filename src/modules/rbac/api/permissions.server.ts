/**
 * Permissions Catalog Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/api/permissions.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type { PermissionEntity } from '../types/rbac.types'

export interface PermissionCatalogItem extends PermissionEntity {
  roleCount: number
  overrideCount: number
}

/**
 * Server function: Get permission catalog with usage counts
 */
export const getPermissionsCatalogServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        moduleId: z.number().optional(),
        resource: z.string().optional(),
        sensitivity: z.string().optional(),
        search: z.string().optional(),
      })
      .parse(data || {})
  )
  .handler(async ({ data }): Promise<PermissionCatalogItem[]> => {
    await requireAuthenticatedContext({
      requiredPermission: ['security.permissions.view', 'security.permissions'],
    })
    const where: any = {}

    if (data.moduleId) {
      where.moduleId = data.moduleId
    }
    if (data.resource) {
      where.resource = data.resource
    }
    if (data.sensitivity) {
      where.sensitivity = data.sensitivity
    }
    if (data.search) {
      where.OR = [
        { key: { contains: data.search, mode: 'insensitive' } },
        { displayName: { contains: data.search, mode: 'insensitive' } },
        { description: { contains: data.search, mode: 'insensitive' } },
      ]
    }

    const rows = await prisma.permission.findMany({
      where,
      include: {
        module: true,
        rolePermissions: {
          select: { roleId: true },
        },
        userOverrides: {
          where: { status: 'ACTIVE' },
          select: { id: true },
        },
      },
      orderBy: [{ moduleId: 'asc' }, { resource: 'asc' }, { action: 'asc' }],
    })

    return rows.map((p) => ({
      id: p.id,
      key: p.key,
      moduleId: p.moduleId,
      resource: p.resource,
      action: p.action,
      displayName: p.displayName,
      description: p.description,
      sensitivity: p.sensitivity as any,
      isActive: p.isActive,
      roleCount: p.rolePermissions.length,
      overrideCount: p.userOverrides.length,
      module: {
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
      },
    }))
  })

