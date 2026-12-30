/**
 * Strict Dashboard Authentication Context Resolver (Server-Only)
 * Feature: 021-company-dashboard-api
 *
 * Wraps `resolveAuthenticatedUser` + `resolveTenantContext` + `findEmployeeForAuthUser`
 * and strictly rejects unauthenticated visitors, unlinked users, inactive/blocked
 * employees, or tenants failing account/schema/subscription checks.
 *
 * @module modules/dashboard/security/auth-context.server
 */

import { bindTenantContextToCurrentRequest } from '@/lib/db/tenant-request-store.server'
import {
  findEmployeeForAuthUser,
  isLoginDisallowedEmployeeStatus,
  resolveAuthenticatedUser,
} from '@/modules/auth/services/auth-session.server'
import { resolveTenantContext } from '@/modules/tenant-context/services/tenant-context-resolver.server'
import type { DashboardAuthContext } from '../types/dashboard.types'
import {
  DashboardAuthError,
  DashboardForbiddenError,
} from '../utils/dashboard-errors'

function extractBearerToken(request?: Request): string | undefined {
  if (!request) return undefined
  const authHeader =
    request.headers.get('authorization') ?? request.headers.get('Authorization')
  if (!authHeader) return undefined
  const match = authHeader.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() || undefined
}

export async function requireDashboardAuth(
  request?: Request,
): Promise<DashboardAuthContext> {
  const bearerToken = extractBearerToken(request)
  const authUser = await resolveAuthenticatedUser(bearerToken)

  if (!authUser) {
    throw new DashboardAuthError('Authentication required to access dashboard')
  }

  const tenantContext = await resolveTenantContext({
    authUserId: authUser.id,
    email: authUser.email,
    request,
  })

  if (!tenantContext.access.canAccessApplication || !tenantContext.schemaName) {
    throw new DashboardForbiddenError(
      tenantContext.access.userMessage || 'Tenant workspace access is restricted',
    )
  }

  bindTenantContextToCurrentRequest(tenantContext)

  const employee = await findEmployeeForAuthUser(authUser.id, authUser.email)

  if (!employee) {
    throw new DashboardAuthError('Authenticated user is not linked to an employee profile')
  }

  if (isLoginDisallowedEmployeeStatus(employee.status) || employee.status !== 'ACTIVE') {
    throw new DashboardForbiddenError(
      'Employee account is not active and cannot access dashboard',
    )
  }

  const companyId = employee.primaryBranch?.companyId
  if (!companyId) {
    throw new DashboardForbiddenError('Employee is not assigned to a valid company branch')
  }

  if (tenantContext.companyId && companyId.toString() !== tenantContext.companyId) {
    throw new DashboardForbiddenError('Employee company does not match resolved tenant')
  }

  return {
    authUserId: authUser.id,
    employeeId: employee.id.toString(),
    companyId: companyId.toString(),
    primaryBranchId: employee.primaryBranchId.toString(),
    employeeNumber: employee.employeeNumber,
    fullName: `${employee.firstName} ${employee.lastName}`.trim(),
    email: employee.email,
    status: employee.status,
  }
}
