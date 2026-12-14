import {
  AuthGuardError,
  requireAuthenticatedContext,
  type AuthenticatedTenantContext,
} from '@/modules/auth/services/request-guard.server'

export interface AuthorizedSupplierContext {
  companyId: bigint
  employeeId: bigint
  authUserId: string
  tenantContext: AuthenticatedTenantContext
  grantedPermissions: string[]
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
