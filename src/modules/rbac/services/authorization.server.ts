/**
 * Centralized Server-Side Authorization Engine
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/services/authorization.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { getCurrentSessionServerFn } from '@/modules/auth/api/auth.server'
import { evaluateEffectivePermission } from '../schemas/override.schema'
import type { UserAuthorizationProfile, ScopeType } from '../types/rbac.types'

export interface AuthorizeOperationInput {
  requiredPermission: string
  branchId?: string | null
  warehouseId?: string | null
  employeeId?: string | null
  authUserId?: string | null
  throwOnDenied?: boolean
}

export interface AuthorizeOperationResult {
  allowed: boolean
  reason: string
  employeeId: string | null
}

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

    // 4. Evaluate permissions against active overrides (strict DENY precedence)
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

    const effectivePermissions: string[] = []
    const deniedPermissions: string[] = []

    for (const p of allPermissions) {
      const res = evaluateEffectivePermission({
        targetPermission: p.key,
        roleGrantedPermissions: Array.from(rolePermissionKeys),
        overrides: overrideEntities,
      })

      if (res.allowed) {
        effectivePermissions.push(p.key)
      } else {
        deniedPermissions.push(p.key)
      }
    }

    // 5. Accessible screens
    const accessibleScreens = allScreens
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

/**
 * Server utility: Authorize a specific operational action
 */
export async function authorizeOperation(
  input: AuthorizeOperationInput
): Promise<AuthorizeOperationResult> {
  const { requiredPermission, branchId, warehouseId, throwOnDenied = false } = input

  let employeeId = input.employeeId

  // If employeeId not passed, resolve from current session
  if (!employeeId) {
    const session = await getCurrentSessionServerFn()
    if (!session.isAuthenticated || !session.employee) {
      if (throwOnDenied) {
        throw new Error('UNAUTHORIZED: No active authenticated session')
      }
      return { allowed: false, reason: 'No active authenticated session', employeeId: null }
    }
    employeeId = session.employee.id
  }

  const empId = BigInt(employeeId)

  // Fetch active assignments & overrides
  const [assignments, overrides] = await Promise.all([
    prisma.employeeRoleAssignment.findMany({
      where: { employeeId: empId, status: 'ACTIVE' },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
        scopes: true,
      },
    }),
    prisma.userPermissionOverride.findMany({
      where: { employeeId: empId, status: 'ACTIVE' },
      include: { permission: true },
    }),
  ])

  // Check role permissions matching scope
  const matchingRolePermissions: string[] = []
  for (const a of assignments) {
    let scopeMatches = false
    if (a.scopeType === 'COMPANY') {
      scopeMatches = true
    } else if (a.scopeType === 'BRANCH') {
      if (!branchId || a.scopes.some((s) => s.branchId && s.branchId.toString() === branchId)) {
        scopeMatches = true
      }
    } else if (a.scopeType === 'WAREHOUSE') {
      if (!warehouseId || a.scopes.some((s) => s.warehouseId && s.warehouseId.toString() === warehouseId)) {
        scopeMatches = true
      }
    }

    if (scopeMatches) {
      for (const rp of a.role.rolePermissions) {
        matchingRolePermissions.push(rp.permission.key)
      }
    }
  }

  // Format overrides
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

  const evaluation = evaluateEffectivePermission({
    targetPermission: requiredPermission,
    roleGrantedPermissions: matchingRolePermissions,
    overrides: overrideEntities,
    context: { branchId, warehouseId },
  })

  if (!evaluation.allowed && throwOnDenied) {
    throw new Error(`FORBIDDEN: ${evaluation.decisionTrace}`)
  }

  return {
    allowed: evaluation.allowed,
    reason: evaluation.decisionTrace,
    employeeId,
  }
}
