/**
 * Centralized Fail-Closed Authentication, Tenant Isolation & CSRF Origin Guard
 *
 * Resolves the authenticated Supabase user + linked ACTIVE employee profile,
 * derives authoritative `companyId` from the database (never from client input
 * or unauthenticated tenant fallbacks), optionally checks RBAC permissions, and
 * validates same-origin headers on state-changing cookie-authenticated requests.
 *
 * @module modules/auth/services/request-guard.server
 */

import { prisma } from '@/lib/db/prisma'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  findEmployeeForAuthUser,
  isLoginDisallowedEmployeeStatus,
  resolveAuthenticatedUser,
} from './auth-session.server'

export class AuthGuardError extends Error {
  readonly status: 401 | 403
  readonly code: 'UNAUTHORIZED' | 'FORBIDDEN'

  constructor(
    message: string,
    status: 401 | 403 = 401,
    code?: 'UNAUTHORIZED' | 'FORBIDDEN',
  ) {
    super(message)
    this.name = 'AuthGuardError'
    this.status = status
    this.code = code ?? (status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN')
  }
}

export interface AuthenticatedTenantContext {
  authUserId: string
  employeeId: bigint
  companyId: bigint
  primaryBranchId: bigint
  email: string
}

export interface RequireAuthOptions {
  requiredPermission?: string | string[]
  branchId?: string | null
  warehouseId?: string | null
  requireSuperAdmin?: boolean
  request?: Request
}

function extractBearerToken(request?: Request): string | undefined {
  if (!request) return undefined
  const authHeader =
    request.headers.get('authorization') ?? request.headers.get('Authorization')
  if (!authHeader) return undefined
  const match = authHeader.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() || undefined
}

async function isEmployeeSuperAdmin(employeeId: bigint): Promise<boolean> {
  const assignment = await prisma.employeeRoleAssignment.findFirst({
    where: {
      employeeId,
      status: 'ACTIVE',
      role: { key: 'super_admin', isActive: true },
    },
    select: { id: true },
  })
  return Boolean(assignment)
}

export async function requireAuthenticatedContext(
  options: RequireAuthOptions = {},
): Promise<AuthenticatedTenantContext> {
  const bearerToken = extractBearerToken(options.request)
  const user = await resolveAuthenticatedUser(bearerToken)

  if (!user) {
    throw new AuthGuardError('UNAUTHORIZED: Authentication required', 401, 'UNAUTHORIZED')
  }

  const employee = await findEmployeeForAuthUser(user.id, user.email)
  if (!employee) {
    throw new AuthGuardError(
      'UNAUTHORIZED: No employee profile linked to this account',
      401,
      'UNAUTHORIZED',
    )
  }

  if (isLoginDisallowedEmployeeStatus(employee.status) || employee.status !== 'ACTIVE') {
    throw new AuthGuardError(
      'FORBIDDEN: Employee account is not active',
      403,
      'FORBIDDEN',
    )
  }

  const companyId = employee.primaryBranch?.companyId
  if (!companyId) {
    throw new AuthGuardError(
      'FORBIDDEN: Employee is not assigned to a valid company branch',
      403,
      'FORBIDDEN',
    )
  }

  if (options.requireSuperAdmin) {
    const superAdminPerm = await authorizeOperation({
      requiredPermission: 'system.super_admin',
      employeeId: employee.id.toString(),
      authUserId: user.id,
      throwOnDenied: false,
    })
    const superAdminRole = superAdminPerm.allowed
      ? true
      : await isEmployeeSuperAdmin(employee.id)

    if (!superAdminRole) {
      throw new AuthGuardError(
        'FORBIDDEN: Super administrator privileges required',
        403,
        'FORBIDDEN',
      )
    }
  }

  if (options.requiredPermission) {
    const permissions = Array.isArray(options.requiredPermission)
      ? options.requiredPermission
      : [options.requiredPermission]

    let allowed = false
    for (const perm of permissions) {
      const res = await authorizeOperation({
        requiredPermission: perm,
        branchId: options.branchId ?? null,
        warehouseId: options.warehouseId ?? null,
        employeeId: employee.id.toString(),
        authUserId: user.id,
        throwOnDenied: false,
      })
      if (res.allowed) {
        allowed = true
        break
      }
    }

    if (!allowed) {
      throw new AuthGuardError(
        `FORBIDDEN: Missing required permission (${permissions.join(' or ')})`,
        403,
        'FORBIDDEN',
      )
    }
  }

  return {
    authUserId: user.id,
    employeeId: employee.id,
    companyId,
    primaryBranchId: employee.primaryBranchId,
    email: employee.email,
  }
}

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Validates same-origin CSRF protections on cookie-authenticated state-changing requests.
 */
export function assertSameOriginRequest(
  request: Request,
): { ok: true } | { ok: false; reason: string } {
  const method = request.method.toUpperCase()
  if (!STATE_CHANGING_METHODS.has(method)) {
    return { ok: true }
  }

  let requestUrl: URL
  try {
    requestUrl = new URL(request.url)
  } catch {
    return { ok: false, reason: 'Invalid request URL' }
  }

  const pathname = requestUrl.pathname
  if (pathname.startsWith('/api/webhooks/') || pathname.startsWith('/webhooks/')) {
    return { ok: true }
  }

  const authHeader =
    request.headers.get('authorization') ?? request.headers.get('Authorization')
  const cookieHeader = request.headers.get('cookie') ?? ''
  if (authHeader && /^Bearer\s+.+/i.test(authHeader) && !cookieHeader.trim()) {
    return { ok: true }
  }

  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase()
  if (secFetchSite === 'cross-site') {
    return { ok: false, reason: 'Cross-site request blocked (Sec-Fetch-Site)' }
  }

  const allowedOrigins = new Set<string>([requestUrl.origin])
  const appUrl = process.env.APP_URL?.trim()
  if (appUrl) {
    try {
      allowedOrigins.add(new URL(appUrl).origin)
    } catch {
      // Ignore malformed APP_URL
    }
  }

  const originHeader = request.headers.get('origin')?.trim()
  if (originHeader) {
    if (originHeader === 'null') {
      return { ok: false, reason: 'Cross-origin request blocked (null Origin)' }
    }
    try {
      const parsedOrigin = new URL(originHeader).origin
      if (!allowedOrigins.has(parsedOrigin)) {
        return { ok: false, reason: 'Cross-origin request blocked (Origin mismatch)' }
      }
      return { ok: true }
    } catch {
      return { ok: false, reason: 'Cross-origin request blocked (malformed Origin)' }
    }
  }

  const refererHeader = request.headers.get('referer')?.trim()
  if (refererHeader) {
    try {
      const parsedReferer = new URL(refererHeader).origin
      if (!allowedOrigins.has(parsedReferer)) {
        return { ok: false, reason: 'Cross-origin request blocked (Referer mismatch)' }
      }
      return { ok: true }
    } catch {
      return { ok: false, reason: 'Cross-origin request blocked (malformed Referer)' }
    }
  }

  if (secFetchSite !== 'same-origin') {
    return { ok: false, reason: 'Missing Origin or Referer on state-changing request' }
  }

  return { ok: true }
}
