import {
  type AuthenticatedTenantContext,
  AuthGuardError,
  requireAuthenticatedContext,
} from '@/modules/auth/services/request-guard.server'

export interface AuthorizedSupplierContext {
  companyId: bigint
  employeeId: bigint
  authUserId: string
  tenantContext: AuthenticatedTenantContext
  grantedPermissions: string[]
}

export function parseBigIntId(
  value: string | number | bigint | null | undefined,
  fieldName = 'ID',
): bigint {
  if (typeof value === 'bigint') {
    if (value <= 0n) {
      throw new Error(`Invalid ${fieldName}: must be a positive integer ID`)
    }
    return value
  }

  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new Error(`Invalid ${fieldName}: must be a positive integer ID`)
    }
    return BigInt(value)
  }

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!/^\d+$/.test(trimmed)) {
      throw new Error(`Invalid ${fieldName}: must be a positive integer ID`)
    }
    const parsed = BigInt(trimmed)
    if (parsed <= 0n) {
      throw new Error(`Invalid ${fieldName}: must be a positive integer ID`)
    }
    return parsed
  }

  throw new Error(`Invalid ${fieldName}: must be a positive integer ID`)
}

export async function requireAuthorizedSupplierContext(
  requiredPermission: string | string[],
  options?: { isMutation?: boolean },
): Promise<AuthorizedSupplierContext> {
  const ctx = await requireAuthenticatedContext({
    requiredPermission,
    isMutation: options?.isMutation,
  })

  if (!ctx.employeeId || ctx.employeeId <= 0n) {
    throw new AuthGuardError(
      'FORBIDDEN: Active employee profile is required for supplier operations.',
      403,
      'FORBIDDEN',
    )
  }

  return {
    companyId: ctx.companyId,
    employeeId: ctx.employeeId,
    authUserId: ctx.authUserId,
    tenantContext: ctx,
    grantedPermissions: Array.isArray(requiredPermission)
      ? [...requiredPermission]
      : [requiredPermission],
  }
}
