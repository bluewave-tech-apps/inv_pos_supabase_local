/**
 * TanStack Router Route Authorization & Tenant Access Guards
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/utils/route-guards
 */

import { redirect } from '@tanstack/react-router'
import { getCurrentSessionServerFn } from '@/modules/auth/api/auth.server'
import { getMyAuthorizationServerFn } from '../services/authorization.server'

/**
 * Route guard: Require authenticated active user session AND validated TenantContext
 */
export async function requireAuth(targetPath?: string) {
  const session = await getCurrentSessionServerFn()

  if (!session.isAuthenticated) {
    throw redirect({
      to: '/auth/login',
      search: {
        redirect:
          targetPath ||
          (typeof window !== 'undefined' ? window.location.pathname : '/'),
      },
    })
  }

  const tenantCtx = session.tenantContext
  if (tenantCtx) {
    if (
      tenantCtx.userType === 'system_admin' &&
      !tenantCtx.supportSession &&
      !targetPath?.startsWith('/platform')
    ) {
      throw redirect({
        to: '/platform/tenants' as never,
      })
    }

    if (!tenantCtx.access.canAccessApplication && tenantCtx.access.redirectPath) {
      throw redirect({
        to: tenantCtx.access.redirectPath as never,
      })
    }
  }

  return session
}

/**
 * Route guard: Require active System Administrator (`bluewave_core.platform_users`)
 * Bypasses tenant subscription checks for platform administration routes.
 */
export async function requirePlatformAdmin(targetPath?: string) {
  const session = await getCurrentSessionServerFn()

  if (!session.isAuthenticated) {
    throw redirect({
      to: '/auth/login',
      search: {
        redirect:
          targetPath ||
          (typeof window !== 'undefined' ? window.location.pathname : '/platform/tenants'),
      },
    })
  }

  if (session.tenantContext?.userType !== 'system_admin') {
    throw redirect({
      to: '/unauthorized',
      search: {
        required: 'platform.admin',
      },
    })
  }

  return session
}

/**
 * Route guard: Require specific granular permission key
 */
export async function requirePermission(permissionKey: string, targetPath?: string) {
  const session = await requireAuth(targetPath)
  const auth = await getMyAuthorizationServerFn()

  const isSuperAdmin =
    auth.effectivePermissions.includes('*') ||
    auth.effectivePermissions.includes('system.super_admin')

  if (!isSuperAdmin && !auth.effectivePermissions.includes(permissionKey)) {
    throw redirect({
      to: '/unauthorized',
      search: {
        required: permissionKey,
      },
    })
  }

  return { session, auth }
}

/**
 * Route guard: Require registered screen access
 */
export async function requireScreen(screenKey: string, targetPath?: string) {
  const session = await requireAuth(targetPath)
  const auth = await getMyAuthorizationServerFn()

  const isSuperAdmin =
    auth.effectivePermissions.includes('*') ||
    auth.effectivePermissions.includes('system.super_admin')

  if (!isSuperAdmin && !auth.accessibleScreens.includes(screenKey)) {
    throw redirect({
      to: '/unauthorized',
      search: {
        required: screenKey,
      },
    })
  }

  return { session, auth }
}
