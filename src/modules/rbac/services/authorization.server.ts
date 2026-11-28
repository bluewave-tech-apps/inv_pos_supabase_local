/**
 * Centralized Server-Side Authorization Engine
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/services/authorization.server
 */

import { createServerFn } from '@tanstack/react-start'
import { prisma } from '@/lib/db/prisma'
import { getCurrentSessionServerFn } from '@/modules/auth/api/auth.server'
import { evaluateEffectivePermission } from '../schemas/override.schema'
import type { UserAuthorizationProfile, ScopeType } from '../types/rbac.types'

/**
 * Server function: Get full authorization profile and permissions of current user
 */
export const getMyAuthorizationServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<UserAuthorizationProfile> => {
    // 1. Get current session
    const sessionResult = await getCurrentSessionServerFn()

    if (!sessionResult.isAuthenticated || !sessionResult.employee) {
      return {
        employeeId: '',
        fullName: 'Anonymous User',
        email: sessionResult.user?.email || '',
        status: 'UNAUTHENTICATED',
        roles: [],
        effectivePermissions: [],
        deniedPermissions: [],
        overrides: [],
        accessibleScreens: [],
        accessibleModules: [],
      }
    }

    const employeeId = BigInt(sessionResult.employee.id)

    // 2. Fetch assignments, overrides, permissions, screens
    const [assignments, overrides, allPermissions, allScreens] = await Promise.all([
      prisma.employeeRoleAssignment.findMany({
        where: { employeeId, status: 'ACTIVE' },
        include: {
          role: {
            include: {
              rolePermissions: {
                include: {
                  permission: {
                    select: { key: true },
                  },
                },
              },
            },
          },
          scopes: {
            include: {
              branch: { select: { name: true } },
              warehouse: { select: { name: true } },
            },
          },
        },
      }),
      prisma.userPermissionOverride.findMany({
        where: { employeeId, status: 'ACTIVE' },
        include: { permission: true },
      }),
      prisma.permission.findMany({
        where: { isActive: true },
        select: { id: true, key: true },
      }),
      prisma.screen.findMany({
        where: { isActive: true },
        select: { key: true, routePath: true, requiredPermissionKey: true },
      }),
    ])

    // 3. Collect role-granted permissions
    const rolePermissionKeys = new Set<string>()
    const rolesSummary: UserAuthorizationProfile['roles'] = []

    for (const a of assignments) {
      const targetNames = a.scopes.map((s) => s.branch?.name || s.warehouse?.name || 'Target')
      rolesSummary.push({
        roleId: a.role.id,
        roleKey: a.role.key,
        roleName: a.role.name,
        roleType: a.role.roleType as any,
        scopeType: a.scopeType as ScopeType,
        targetNames,
      })

      for (const rp of a.role.rolePermissions) {
        rolePermissionKeys.add(rp.permission.key)
      }
    }

    // 4. Evaluate permissions against active overrides (strict DENY precedence with Super Admin root guarantee)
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

    const isSuperAdmin =
      assignments.some((a) => a.role.key === 'super_admin') ||
      rolePermissionKeys.has('*') ||
      rolePermissionKeys.has('system.super_admin')

    const effectivePermissions: string[] = []
    const deniedPermissions: string[] = []

    if (isSuperAdmin) {
      // Super Admin receives 100% of available system permissions and wildcard '*'
      for (const p of allPermissions) {
        effectivePermissions.push(p.key)
      }
      if (!effectivePermissions.includes('*')) effectivePermissions.push('*')
      if (!effectivePermissions.includes('system.super_admin')) effectivePermissions.push('system.super_admin')
    } else {
      for (const p of allPermissions) {
        const res = evaluateEffectivePermission({
          targetPermission: p.key,
          roleGrantedPermissions: Array.from(rolePermissionKeys),
          overrides: overrideEntities,
          isSuperAdmin: false,
        })

        if (res.allowed) {
          effectivePermissions.push(p.key)
        } else {
          deniedPermissions.push(p.key)
        }
      }
    }

    // 5. Accessible screens
    const accessibleScreens = isSuperAdmin
      ? allScreens.map((s) => s.key)
      : allScreens
          .filter((s) => effectivePermissions.includes(s.requiredPermissionKey) || effectivePermissions.includes('*'))
          .map((s) => s.key)

    // 6. Accessible modules
    const accessibleModules = Array.from(
      new Set(effectivePermissions.map((p) => p.split('.')[0]))
    )

    return {
      employeeId: sessionResult.employee.id,
      fullName: sessionResult.employee.fullName,
      email: sessionResult.employee.email,
      status: sessionResult.employee.status,
      primaryBranchId: sessionResult.employee.primaryBranchId,
      authUserId: sessionResult.user?.id || null,
      roles: rolesSummary,
      effectivePermissions,
      deniedPermissions,
      overrides: overrides.map((o) => ({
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
