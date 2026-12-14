import {
  AuthGuardError,
  requireAuthenticatedContext,
  type AuthenticatedTenantContext,
} from '@/modules/auth/services/request-guard.server'

export async function requireAuthorizedPromotionContext(
  requiredPermission: string | string[],
  request?: Request,
): Promise<AuthenticatedTenantContext> {
  const ctx = await requireAuthenticatedContext({
    requiredPermission,
    request,
  })

  if (ctx.employeeId <= 0n && ctx.userType !== 'system_admin') {
    throw new AuthGuardError(
      'FORBIDDEN: Active employee profile is required.',
      403,
      'FORBIDDEN',
    )
  }

  return ctx
}
