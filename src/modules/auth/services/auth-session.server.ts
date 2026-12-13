/**
 * Server-Only Authentication & Session Resolution Service
 * Feature: 003-auth-rbac-system
 * @module modules/auth/services/auth-session.server
 */

import { z } from 'zod'
import type { User } from '@supabase/supabase-js'
import { getRequest } from '@tanstack/react-start/server'
import { prisma } from '@/lib/db/prisma'
import {
  createCookieSupabaseClient,
  createSSRClient,
  createServerSupabaseClient,
} from '@/lib/supabase/server'
import type { AuthEmployeeProfile } from '../types/auth.types'

export const BLOCKED_EMPLOYEE_STATUSES = new Set([
  'DEACTIVATED',
  'SUSPENDED',
  'BLOCKED',
] as const)

export const NON_LOGIN_EMPLOYEE_STATUSES = new Set([
  'DEACTIVATED',
  'SUSPENDED',
  'BLOCKED',
  'DRAFT',
] as const)

const ALLOWED_PROFILE_STATUSES = new Set<AuthEmployeeProfile['status']>([
  'DRAFT',
  'INVITED',
  'PENDING_VERIFICATION',
  'ACTIVE',
  'SUSPENDED',
  'DEACTIVATED',
  'BLOCKED',
])

const uuidSchema = z.string().uuid()

export const EMPLOYEE_PROFILE_INCLUDE = {
  department: { select: { id: true, name: true } },
  primaryBranch: { select: { id: true, name: true, companyId: true } },
} as const

export interface EmployeeProfileRecord {
  id: bigint
  authUserId: string | null
  employeeNumber: string
  firstName: string
  lastName: string
  email: string
  jobTitle: string | null
  departmentId: bigint | null
  primaryBranchId: bigint
  status: string
  isPasswordChanged: boolean | null
  joinedAt: Date | null
  department: { id: bigint; name: string } | null
  primaryBranch: { id: bigint; name: string; companyId: bigint } | null
}

export function isBlockedEmployeeStatus(status: string): boolean {
  return BLOCKED_EMPLOYEE_STATUSES.has(
    status as 'DEACTIVATED' | 'SUSPENDED' | 'BLOCKED',
  )
}

export function isLoginDisallowedEmployeeStatus(status: string): boolean {
  return NON_LOGIN_EMPLOYEE_STATUSES.has(
    status as 'DEACTIVATED' | 'SUSPENDED' | 'BLOCKED' | 'DRAFT',
  )
}

/**
 * Resolve the currently authenticated Supabase user via explicit Bearer token,
 * request Authorization header, or SSR cookies.
 */
export async function resolveAuthenticatedUser(
  explicitToken?: string,
): Promise<User | null> {
  if (explicitToken) {
    try {
      const tokenClient = createServerSupabaseClient(explicitToken)
      const { data, error } = await tokenClient.auth.getUser(explicitToken)
      if (!error && data?.user) {
        return data.user
      }
    } catch (err) {
      console.warn('[auth-session] Explicit token verification failed:', err)
    }
  }

  try {
    const requestClient = createServerSupabaseClient()
    const { data, error } = await requestClient.auth.getUser()
    if (!error && data?.user) {
      return data.user
    }
  } catch (err) {
    console.warn('[auth-session] Request context verification failed:', err)
  }

  try {
    const cookieClient = createCookieSupabaseClient()
    if (cookieClient) {
      const { data, error } = await cookieClient.auth.getUser()
      if (!error && data?.user) {
        return data.user
      }
    }
  } catch (err) {
    console.warn('[auth-session] Cookie session verification failed:', err)
  }

  return null
}

/**
 * Resolve the authenticated Supabase user directly from an incoming Request
 * before TanStack Start's async request store is initialized (e.g. src/server.ts).
 */
export async function resolveAuthenticatedUserFromRequest(
  request: Request,
): Promise<User | null> {
  const authHeader =
    request.headers.get('authorization') ?? request.headers.get('Authorization')
  if (authHeader && /^Bearer\s+.+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (token) {
      try {
        const tokenClient = createServerSupabaseClient(token)
        const { data, error } = await tokenClient.auth.getUser(token)
        if (!error && data?.user) {
          return data.user
        }
      } catch (err) {
        console.warn('[auth-session] Request Bearer verification failed:', err)
      }
    }
  }

  const cookieHeader = request.headers.get('cookie') ?? ''
  if (!cookieHeader.includes('sb-')) {
    return null
  }

  try {
    const ssrClient = createSSRClient({ request })
    const { data, error } = await ssrClient.auth.getUser()
    if (!error && data?.user) {
      return data.user
    }
  } catch (err) {
    console.warn('[auth-session] Request cookie verification failed:', err)
  }

  return null
}

/**
 * Deterministic two-step employee lookup:
 * 1. Exact UUID match by unique `authUserId`.
 * 2. Case-insensitive email match ONLY for unlinked (`authUserId: null`) rows.
 */
export async function findEmployeeForAuthUser(
  authUserId: string,
  email?: string | null,
) {
  const parsedUuid = uuidSchema.safeParse(authUserId)
  if (parsedUuid.success) {
    const linkedEmployee = await prisma.employee.findUnique({
      where: { authUserId: parsedUuid.data },
      include: EMPLOYEE_PROFILE_INCLUDE,
    })
    if (linkedEmployee) {
      return linkedEmployee
    }
  }

  const normalizedEmail = email?.trim()
  if (!normalizedEmail) {
    return null
  }

  return prisma.employee.findFirst({
    where: {
      email: { equals: normalizedEmail, mode: 'insensitive' },
      authUserId: null,
    },
    include: EMPLOYEE_PROFILE_INCLUDE,
  })
}

function normalizeEmployeeStatus(status: string): AuthEmployeeProfile['status'] {
  if (ALLOWED_PROFILE_STATUSES.has(status as AuthEmployeeProfile['status'])) {
    return status as AuthEmployeeProfile['status']
  }
  return 'DRAFT'
}

export function mapEmployeeToAuthProfile(
  employee: EmployeeProfileRecord,
): AuthEmployeeProfile {
  return {
    id: employee.id.toString(),
    companyId: employee.primaryBranch?.companyId
      ? employee.primaryBranch.companyId.toString()
      : null,
    employeeNumber: employee.employeeNumber,
    firstName: employee.firstName,
    lastName: employee.lastName,
    fullName: `${employee.firstName} ${employee.lastName}`,
    email: employee.email,
    jobTitle: employee.jobTitle,
    departmentId: employee.departmentId ? employee.departmentId.toString() : null,
    departmentName: employee.department?.name || null,
    primaryBranchId: employee.primaryBranchId.toString(),
    primaryBranchName: employee.primaryBranch?.name || null,
    status: normalizeEmployeeStatus(employee.status),
    isPasswordChanged: employee.isPasswordChanged ?? false,
  }
}

/**
 * Clear SSR auth cookies safely on logout or session rejection.
 */
export async function signOutCurrentRequestSession(): Promise<void> {
  try {
    const cookieClient = createCookieSupabaseClient()
    if (cookieClient) {
      await cookieClient.auth.signOut()
    }
  } catch (err) {
    console.warn('[auth-session] Failed to clear SSR auth cookies during signOut:', err)
  }
}

export function extractRequestAuditContext(): {
  ipAddress: string | null
  userAgent: string | null
  origin: string | null
} {
  try {
    const request = getRequest()
    if (!request) {
      return { ipAddress: null, userAgent: null, origin: null }
    }

    const forwardedFor = request.headers.get('x-forwarded-for')
    const realIp = request.headers.get('x-real-ip')
    const ipAddress = forwardedFor
      ? forwardedFor.split(',')[0]?.trim() || null
      : realIp?.trim() || null
    const userAgent = request.headers.get('user-agent') || null

    let origin: string | null = null
    try {
      origin = new URL(request.url).origin
    } catch {
      origin = request.headers.get('origin') || null
    }

    return { ipAddress, userAgent, origin }
  } catch {
    return { ipAddress: null, userAgent: null, origin: null }
  }
}

export function formatSanitizedDatabaseError(err: unknown): {
  name: string
  code: string
} {
  if (err && typeof err === 'object') {
    const record = err as Record<string, unknown>
    return {
      name: typeof record.name === 'string' ? record.name : 'Error',
      code: typeof record.code === 'string' ? record.code : 'UNKNOWN',
    }
  }
  return { name: 'UnknownError', code: 'UNKNOWN' }
}
