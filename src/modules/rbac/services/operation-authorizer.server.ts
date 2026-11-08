/**
2:  * Server-Side Operational Action Authorizer
3:  * Feature: 003-auth-rbac-system
4:  * @module modules/rbac/services/operation-authorizer.server
5:  */

import { prisma } from '@/lib/db/prisma'
import { getCurrentSessionServerFn } from '@/modules/auth/api/auth.server'
import { evaluateEffectivePermission } from '../schemas/override.schema'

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

  const isSuperAdmin =
    assignments.some((a) => a.role.key === 'super_admin') ||
    matchingRolePermissions.includes('*') ||
    matchingRolePermissions.includes('system.super_admin')

  const evaluation = evaluateEffectivePermission({
    targetPermission: requiredPermission,
    roleGrantedPermissions: matchingRolePermissions,
    overrides: overrideEntities,
    isSuperAdmin,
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

