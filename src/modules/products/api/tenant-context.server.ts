import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type { TenantUserType } from '@/modules/tenant-context/types/tenant-context.types'

export interface TenantContext {
  companyId: bigint
  employeeId: bigint | null
  userId: string | null
  branchId: bigint | null
  tenantId: string
  parentTenantId: string | null
  schemaName: string
  userType: TenantUserType
}

/**
 * Resolves the authenticated tenant context from the current server request.
 * Fails closed with UNAUTHORIZED/FORBIDDEN when no valid active session/tenant exists.
 */
export async function getTenantContext(): Promise<TenantContext> {
  const ctx = await requireAuthenticatedContext()
  return {
    companyId: ctx.companyId,
    employeeId: ctx.employeeId,
    userId: ctx.authUserId,
    branchId: ctx.primaryBranchId,
    tenantId: ctx.tenantId,
    parentTenantId: ctx.parentTenantId,
    schemaName: ctx.schemaName,
    userType: ctx.userType,
  }
}
