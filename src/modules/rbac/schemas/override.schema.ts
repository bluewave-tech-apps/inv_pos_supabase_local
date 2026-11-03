/**
 * Permission Override Zod Schemas
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/schemas/override.schema
 */

import { z } from 'zod'

export const createPermissionOverrideSchema = z
  .object({
    employeeId: z.string().min(1, 'Employee ID is required'),
    permissionId: z.string().uuid('Valid permission ID is required'),
    effect: z.enum(['GRANT', 'DENY'], {
      required_error: 'Effect must be either GRANT or DENY',
    }),
    scopeType: z.enum(['COMPANY', 'BRANCH', 'WAREHOUSE']).default('COMPANY'),
    branchId: z.string().optional().nullable(),
    warehouseId: z.string().optional().nullable(),
    effectiveFrom: z.string().optional(),
    effectiveTo: z.string().optional().nullable(),
    reason: z
      .string()
      .min(5, 'Documented business justification must be at least 5 characters')
      .max(500, 'Reason cannot exceed 500 characters'),
  })
  .refine(
    (data) => {
      if (data.scopeType === 'BRANCH' && !data.branchId) {
        return false
      }
      return true
    },
    {
      message: 'Branch target is required when scope is set to BRANCH',
      path: ['branchId'],
    }
  )
  .refine(
    (data) => {
      if (data.scopeType === 'WAREHOUSE' && !data.warehouseId) {
        return false
      }
      return true
    },
    {
      message: 'Warehouse target is required when scope is set to WAREHOUSE',
      path: ['warehouseId'],
    }
  )
  .refine(
    (data) => {
      if (data.effectiveFrom && data.effectiveTo) {
        const from = new Date(data.effectiveFrom)
        const to = new Date(data.effectiveTo)
        if (to < from) {
          return false
        }
      }
      return true
    },
    {
      message: 'Effective To date must be after Effective From date',
      path: ['effectiveTo'],
    }
  )

export type CreatePermissionOverrideInput = z.infer<typeof createPermissionOverrideSchema>

export const revokePermissionOverrideSchema = z.object({
  overrideId: z.string().uuid('Valid override ID is required'),
  revocationReason: z
    .string()
    .min(5, 'Revocation reason must be at least 5 characters')
    .max(500, 'Revocation reason cannot exceed 500 characters'),
})

export type RevokePermissionOverrideInput = z.infer<typeof revokePermissionOverrideSchema>

export interface EffectivePermissionCheckInput {
  targetPermission: string
  roleGrantedPermissions: string[]
  isSuperAdmin?: boolean
  overrides: Array<{
    permissionKey: string
    effect: 'GRANT' | 'DENY'
    status: 'ACTIVE' | 'REVOKED'
    scopeType?: 'COMPANY' | 'BRANCH' | 'WAREHOUSE' | null
    branchId?: string | null
    warehouseId?: string | null
    effectiveFrom: string | Date
    effectiveTo?: string | Date | null
  }>
  context?: {
    branchId?: string | null
    warehouseId?: string | null
    now?: Date
  }
}

export interface EffectivePermissionCheckResult {
  allowed: boolean
  decisionTrace: string
  matchedOverride?: {
    effect: 'GRANT' | 'DENY'
    permissionKey: string
  }
}

/**
 * Pure evaluation function for permission overrides with strict DENY precedence
 */
export function evaluateEffectivePermission(
  input: EffectivePermissionCheckInput
): EffectivePermissionCheckResult {
  const { targetPermission, roleGrantedPermissions, overrides, isSuperAdmin, context = {} } = input
  const currentTime = context.now || new Date()

  // 0. Super Admin root guarantee: Immune to DENY overrides and automatically granted
  if (
    isSuperAdmin ||
    roleGrantedPermissions.includes('*') ||
    roleGrantedPermissions.includes('system.super_admin')
  ) {
    return {
      allowed: true,
      decisionTrace: `Super Admin root guarantee granted for '${targetPermission}' (immune to DENY)`,
    }
  }

  // 1. Filter active, valid overrides for the target permission
  const relevantOverrides = overrides.filter((o) => {
    if (o.permissionKey !== targetPermission && o.permissionKey !== '*') {
      return false
    }
    if (o.status !== 'ACTIVE') {
      return false
    }

    const from = new Date(o.effectiveFrom)
    if (currentTime < from) {
      return false
    }

    if (o.effectiveTo) {
      const to = new Date(o.effectiveTo)
      if (currentTime > to) {
        return false
      }
    }

    // Check scope match
    if (o.scopeType === 'BRANCH' && o.branchId) {
      if (context.branchId && context.branchId !== o.branchId) {
        return false
      }
    }

    if (o.scopeType === 'WAREHOUSE' && o.warehouseId) {
      if (context.warehouseId && context.warehouseId !== o.warehouseId) {
        return false
      }
    }

    return true
  })

  // 2. Strict Precedence: ANY matching active DENY strictly denies access
  const denyOverride = relevantOverrides.find((o) => o.effect === 'DENY')
  if (denyOverride) {
    return {
      allowed: false,
      decisionTrace: `Explicit DENY override for '${denyOverride.permissionKey}' overrides any role grants`,
      matchedOverride: {
        effect: 'DENY',
        permissionKey: denyOverride.permissionKey,
      },
    }
  }

  // 3. Matching active GRANT override grants access immediately
  const grantOverride = relevantOverrides.find((o) => o.effect === 'GRANT')
  if (grantOverride) {
    return {
      allowed: true,
      decisionTrace: `Explicit GRANT override granted for '${grantOverride.permissionKey}'`,
      matchedOverride: {
        effect: 'GRANT',
        permissionKey: grantOverride.permissionKey,
      },
    }
  }

  // 4. Fallback to Role permissions
  const roleHasPermission = roleGrantedPermissions.includes(targetPermission)
  if (roleHasPermission) {
    return {
      allowed: true,
      decisionTrace: `Access permitted via assigned role grant for '${targetPermission}'`,
    }
  }

  // 5. Default Deny
  return {
    allowed: false,
    decisionTrace: `Default Deny: No role grant or GRANT override found for '${targetPermission}'`,
  }
}

