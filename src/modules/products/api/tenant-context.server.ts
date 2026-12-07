import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'

export interface TenantContext {
  companyId: bigint
  employeeId: bigint | null
  userId: string | null
}

/**
 * Resolves the authenticated tenant context from the current server request.
 * Fails closed with UNAUTHORIZED when no valid active employee session exists.
 */
export async function getTenantContext(): Promise<TenantContext> {
  const ctx = await requireAuthenticatedContext()
  return {
    companyId: ctx.companyId,
    employeeId: ctx.employeeId,
    userId: ctx.authUserId,
  }
}
