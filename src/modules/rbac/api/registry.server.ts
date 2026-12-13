/**
 * Modules & Screens Registry Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/api/registry.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { logSecurityEvent } from '../services/audit.server'
import { authorizeOperation } from '../services/operation-authorizer.server'
import type { ModuleEntity, ScreenEntity } from '../types/rbac.types'

/**
 * Server function: Get all business modules in the registry
 */
export const getModulesRegistryServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<ModuleEntity[]> => {
    await requireAuthenticatedContext()

    const modules = await prisma.module.findMany({
      orderBy: { displayOrder: 'asc' },
      include: {
        screens: {
          select: { id: true },
        },
        permissions: {
          select: { id: true },
        },
      },
    })

    return modules.map((m) => ({
      id: m.id,
      key: m.key,
      name: m.name,
      description: m.description,
      icon: m.icon,
      routePrefix: m.routePrefix,
      displayOrder: m.displayOrder,
      isActive: m.isActive,
      isNavVisible: m.isNavVisible,
      parentModuleId: m.parentModuleId,
    }))
  })

/**
 * Server function: Get all screens in the registry, optionally filtered by module
 */
export const getScreensRegistryServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        moduleId: z.number().optional(),
        search: z.string().optional(),
      })
      .parse(data || {})
  )
  .handler(async ({ data }): Promise<ScreenEntity[]> => {
    await requireAuthenticatedContext()

    const where: any = {}

    if (data.moduleId) {
      where.moduleId = data.moduleId
    }
    if (data.search) {
      where.OR = [
        { name: { contains: data.search, mode: 'insensitive' } },
        { key: { contains: data.search, mode: 'insensitive' } },
        { routePath: { contains: data.search, mode: 'insensitive' } },
        { requiredPermissionKey: { contains: data.search, mode: 'insensitive' } },
      ]
    }

    const screens = await prisma.screen.findMany({
      where,
      orderBy: [{ moduleId: 'asc' }, { displayOrder: 'asc' }],
      include: {
        module: true,
      },
    })

    return screens.map((s) => ({
      id: s.id,
      moduleId: s.moduleId,
      key: s.key,
      name: s.name,
      description: s.description,
      routePath: s.routePath,
      requiredPermissionKey: s.requiredPermissionKey,
      parentScreenId: s.parentScreenId,
      displayOrder: s.displayOrder,
      isActive: s.isActive,
      isNavVisible: s.isNavVisible,
      module: {
        id: s.module.id,
        key: s.module.key,
        name: s.module.name,
        description: s.module.description,
        icon: s.module.icon,
        routePrefix: s.module.routePrefix,
        displayOrder: s.module.displayOrder,
        isActive: s.module.isActive,
        isNavVisible: s.module.isNavVisible,
        parentModuleId: s.module.parentModuleId,
      },
    }))
  })

/**
 * Server function: Toggle module operational active status or nav visibility
 */
export const updateModuleStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        moduleId: z.number(),
        isActive: z.boolean().optional(),
        isNavVisible: z.boolean().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'security.modules.view',
      throwOnDenied: true,
    })

    const updateData: any = {}
    if (data.isActive !== undefined) updateData.isActive = data.isActive
    if (data.isNavVisible !== undefined) updateData.isNavVisible = data.isNavVisible

    const mod = await prisma.module.update({
      where: { id: data.moduleId },
      data: updateData,
    })

    await logSecurityEvent({
      eventType: 'MODULE_UPDATED',
      targetEntityType: 'ROLE',
      targetEntityId: mod.key,
      newValues: updateData,
      reason: `Module ${mod.key} settings updated`,
    })

    return { success: true, message: `Module ${mod.name} updated successfully` }
  })

