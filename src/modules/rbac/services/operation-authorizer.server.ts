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
  authUserId?: string | null
}

export interface AuthorizedWarehouseScope {
  allowed: boolean
  isUnrestricted: boolean
  allowedBranchIds: bigint[]
  allowedWarehouseIds: bigint[]
  deniedBranchIds: bigint[]
  deniedWarehouseIds: bigint[]
  employeeId: string | null
  authUserId: string | null
  reason: string
}

/**
 * Server utility: Authorize a specific operational action
 */
export async function authorizeOperation(
  input: AuthorizeOperationInput
): Promise<AuthorizeOperationResult> {
  const { requiredPermission, branchId, warehouseId, throwOnDenied = false } = input

  let employeeId = input.employeeId
  let authUserId = input.authUserId ?? null

  // If employeeId not passed, resolve from current session
  if (!employeeId) {
    const session = await getCurrentSessionServerFn()
    if (!session.isAuthenticated || !session.employee) {
      if (throwOnDenied) {
        throw new Error('UNAUTHORIZED: No active authenticated session')
      }
      return { allowed: false, reason: 'No active authenticated session', employeeId: null, authUserId: null }
    }
    employeeId = session.employee.id
    authUserId = session.user?.id ?? null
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
    authUserId,
  }
}

/**
 * Server utility: Resolve authorized warehouse/branch listing scope for a permission
 */
export async function resolveAuthorizedWarehouseScope(input: {
  requiredPermission: string
  employeeId?: string | null
  authUserId?: string | null
  throwOnDenied?: boolean
}): Promise<AuthorizedWarehouseScope> {
  const { requiredPermission, throwOnDenied = false } = input

  let employeeId = input.employeeId ?? null
  let authUserId = input.authUserId ?? null

  if (!employeeId) {
    const session = await getCurrentSessionServerFn()
    if (!session.isAuthenticated || !session.employee) {
      if (throwOnDenied) {
        throw new Error('UNAUTHORIZED: No active authenticated session')
      }
      return {
        allowed: false,
        isUnrestricted: false,
        allowedBranchIds: [],
        allowedWarehouseIds: [],
        deniedBranchIds: [],
        deniedWarehouseIds: [],
        employeeId: null,
        authUserId: null,
        reason: 'No active authenticated session',
      }
    }
    employeeId = session.employee.id
    authUserId = session.user?.id ?? null
  }

  const empId = BigInt(employeeId)
  const now = new Date()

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

  const isSuperAdmin = assignments.some(
    (a) =>
      a.role.key === 'super_admin' ||
      a.role.rolePermissions.some(
        (rp) => rp.permission.key === '*' || rp.permission.key === 'system.super_admin'
      )
  )

  if (isSuperAdmin) {
    return {
      allowed: true,
      isUnrestricted: true,
      allowedBranchIds: [],
      allowedWarehouseIds: [],
      deniedBranchIds: [],
      deniedWarehouseIds: [],
      employeeId,
      authUserId,
      reason: `Super Admin root guarantee granted for '${requiredPermission}'`,
    }
  }

  const activeMatchingOverrides = overrides.filter((o) => {
    if (o.permission.key !== requiredPermission && o.permission.key !== '*') {
      return false
    }
    if (o.status !== 'ACTIVE') {
      return false
    }
    if (now < new Date(o.effectiveFrom)) {
      return false
    }
    if (o.effectiveTo && now > new Date(o.effectiveTo)) {
      return false
    }
    return true
  })

  // Global COMPANY-level DENY override blocks all access
  const hasCompanyDeny = activeMatchingOverrides.some(
    (o) => o.effect === 'DENY' && (!o.scopeType || o.scopeType === 'COMPANY')
  )
  if (hasCompanyDeny) {
    if (throwOnDenied) {
      throw new Error(`FORBIDDEN: Explicit DENY override for '${requiredPermission}'`)
    }
    return {
      allowed: false,
      isUnrestricted: false,
      allowedBranchIds: [],
      allowedWarehouseIds: [],
      deniedBranchIds: [],
      deniedWarehouseIds: [],
      employeeId,
      authUserId,
      reason: `Explicit COMPANY DENY override for '${requiredPermission}'`,
    }
  }

  const deniedBranchIdSet = new Set<bigint>()
  const deniedWarehouseIdSet = new Set<bigint>()
  const allowedBranchIdSet = new Set<bigint>()
  const allowedWarehouseIdSet = new Set<bigint>()
  let isCompanyGranted = false

  for (const o of activeMatchingOverrides) {
    if (o.effect === 'DENY') {
      if (o.scopeType === 'BRANCH' && o.branchId != null) {
        deniedBranchIdSet.add(o.branchId)
      } else if (o.scopeType === 'WAREHOUSE' && o.warehouseId != null) {
        deniedWarehouseIdSet.add(o.warehouseId)
      }
    } else if (o.effect === 'GRANT') {
      if (!o.scopeType || o.scopeType === 'COMPANY') {
        isCompanyGranted = true
      } else if (o.scopeType === 'BRANCH' && o.branchId != null) {
        allowedBranchIdSet.add(o.branchId)
      } else if (o.scopeType === 'WAREHOUSE' && o.warehouseId != null) {
        allowedWarehouseIdSet.add(o.warehouseId)
      }
    }
  }

  for (const a of assignments) {
    const roleGrantsPerm = a.role.rolePermissions.some(
      (rp) => rp.permission.key === requiredPermission || rp.permission.key === '*'
    )
    if (!roleGrantsPerm) continue

    if (a.scopeType === 'COMPANY') {
      isCompanyGranted = true
    } else if (a.scopeType === 'BRANCH') {
      for (const s of a.scopes) {
        if (s.branchId != null) allowedBranchIdSet.add(s.branchId)
      }
    } else if (a.scopeType === 'WAREHOUSE') {
      for (const s of a.scopes) {
        if (s.warehouseId != null) allowedWarehouseIdSet.add(s.warehouseId)
      }
    }
  }

  // Remove explicitly denied branches from allowedBranchIdSet
  for (const deniedBr of deniedBranchIdSet) {
    allowedBranchIdSet.delete(deniedBr)
  }
  for (const deniedWh of deniedWarehouseIdSet) {
    allowedWarehouseIdSet.delete(deniedWh)
  }

  const allowedBranchIds = Array.from(allowedBranchIdSet)
  const allowedWarehouseIds = Array.from(allowedWarehouseIdSet)
  const deniedBranchIds = Array.from(deniedBranchIdSet)
  const deniedWarehouseIds = Array.from(deniedWarehouseIdSet)

  const allowed = isCompanyGranted || allowedBranchIds.length > 0 || allowedWarehouseIds.length > 0

  if (!allowed && throwOnDenied) {
    throw new Error(`FORBIDDEN: Missing permission '${requiredPermission}'`)
  }

  return {
    allowed,
    isUnrestricted: isCompanyGranted,
    allowedBranchIds,
    allowedWarehouseIds,
    deniedBranchIds,
    deniedWarehouseIds,
    employeeId,
    authUserId,
    reason: isCompanyGranted
      ? `COMPANY-wide grant for '${requiredPermission}'`
      : allowed
        ? `Scoped grant for '${requiredPermission}'`
        : `Default Deny: Missing permission '${requiredPermission}'`,
  }
}

