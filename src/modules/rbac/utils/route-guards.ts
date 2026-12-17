/**
 * TanStack Router Route Authorization & Tenant Access Guards
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/utils/route-guards
 */

import type { QueryClient } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'
import { isBrowserOffline } from '@/lib/pwa/connectivity'
import { supabase } from '@/lib/supabase/client'
import { getCurrentSessionServerFn } from '@/modules/auth/api/auth.server'
import { useAuthStore } from '@/modules/auth/hooks/useAuth'
import type { CurrentSessionResponse } from '@/modules/auth/types/auth.types'
import {
  clearRouteSessionCache,
  getCachedClientRouteSession,
  getInFlightClientRouteSession,
  primeRouteSessionCache,
  ROUTE_SESSION_QUERY_KEY,
  setInFlightClientRouteSession,
} from '@/modules/auth/utils/route-session-cache'
import { getMyAuthorizationServerFn } from '../services/authorization.server'

const UNAUTHENTICATED_SESSION: CurrentSessionResponse = {
  user: null,
  employee: null,
  tenantContext: null,
  isAuthenticated: false,
  errorCode: 'UNAUTHENTICATED',
}

export function normalizePathname(pathname: string): string {
  const trimmed = (pathname || '/').trim()
  if (!trimmed || trimmed === '/') {
    return '/'
  }
  const withoutQuery = trimmed.split(/[?#]/)[0] || '/'
  const normalized = withoutQuery.replace(/\/+$/, '')
  return normalized || '/'
}

export function isPublicAuthRoute(pathname: string): boolean {
  const normalized = normalizePathname(pathname)
  return normalized === '/auth' || normalized.startsWith('/auth/')
}

export function isLoginRoute(pathname: string): boolean {
  return normalizePathname(pathname) === '/auth/login'
}

export function isTenantStatusRoute(pathname: string): boolean {
  const normalized = normalizePathname(pathname)
  return normalized === '/tenant' || normalized.startsWith('/tenant/')
}

export function isTenantAccessExemptRoute(pathname: string): boolean {
  const normalized = normalizePathname(pathname)
  return (
    isTenantStatusRoute(normalized) ||
    normalized === '/unauthorized' ||
    normalized === '/settings/subscription'
  )
}

export function isMinimalChromeRoute(pathname: string): boolean {
  return isPublicAuthRoute(pathname) || isTenantStatusRoute(pathname)
}

export function buildSafeRedirectTarget(pathname: string, searchStr?: string): string {
  const rawPath = (pathname || '/').trim()
  if (!rawPath.startsWith('/') || rawPath.startsWith('//')) {
    return '/'
  }

  const normalized = normalizePathname(rawPath)
  if (isPublicAuthRoute(normalized)) {
    return '/'
  }

  const cleanSearch = (searchStr || '').trim()
  if (!cleanSearch || cleanSearch === '?') {
    return rawPath
  }

  const formattedSearch = cleanSearch.startsWith('?') ? cleanSearch : `?${cleanSearch}`
  return `${rawPath}${formattedSearch}`
}

export function getPostAuthHomePath(session: CurrentSessionResponse): string {
  const tenantCtx = session.tenantContext
  if (tenantCtx) {
    if (tenantCtx.userType === 'system_admin' && !tenantCtx.supportSession) {
      return '/platform/tenants'
    }
    if (!tenantCtx.access.canAccessApplication && tenantCtx.access.redirectPath) {
      return tenantCtx.access.redirectPath
    }
  }
  return '/'
}

function getHydratedOfflineSession(): CurrentSessionResponse | null {
  if (typeof window === 'undefined') {
    return null
  }
  const store = useAuthStore.getState()
  if (!store.isAuthenticated || !store.user) {
    return null
  }
  return {
    user: {
      id: store.user.id,
      email: store.user.email,
      emailConfirmedAt: store.user.emailConfirmedAt ?? null,
    },
    employee: store.employeeProfile,
    tenantContext: store.tenantContext ?? null,
    isAuthenticated: true,
  }
}

/**
 * Resolve current session once per SSR request or deduplicated in the browser.
 * Never caches unauthenticated responses and never shares module state across SSR requests.
 */
export async function resolveRouteSession(
  queryClient?: QueryClient,
): Promise<CurrentSessionResponse> {
  // Server-side (SSR): scope exclusively to the per-request QueryClient
  if (typeof window === 'undefined') {
    if (queryClient) {
      const existing = queryClient.getQueryData<CurrentSessionResponse>(
        ROUTE_SESSION_QUERY_KEY,
      )
      if (existing?.isAuthenticated) {
        return existing
      }
    }

    const session = await getCurrentSessionServerFn()
    if (session.isAuthenticated && queryClient) {
      queryClient.setQueryData(ROUTE_SESSION_QUERY_KEY, session)
    }
    return session
  }

  // Browser offline PWA fallback: allow already-hydrated authenticated user, block logged-out visitors
  if (isBrowserOffline()) {
    return getHydratedOfflineSession() ?? UNAUTHENTICATED_SESSION
  }

  const cached = getCachedClientRouteSession()
  if (cached) {
    return cached
  }

  const inFlight = getInFlightClientRouteSession()
  if (inFlight) {
    return inFlight
  }

  const requestPromise = (async (): Promise<CurrentSessionResponse> => {
    try {
      let accessToken: string | undefined
      try {
        const { data } = await supabase.auth.getSession()
        accessToken = data?.session?.access_token
      } catch {
        accessToken = undefined
      }

      const session = await getCurrentSessionServerFn(
        accessToken
          ? { headers: { Authorization: `Bearer ${accessToken}` } }
          : undefined,
      )

      if (session.isAuthenticated) {
        primeRouteSessionCache(session, queryClient)
        return session
      }

      clearRouteSessionCache(queryClient)
      return session
    } catch (err: unknown) {
      const isNetworkFailure =
        isBrowserOffline() ||
        (err instanceof TypeError && err.message.toLowerCase().includes('fetch'))
      if (isNetworkFailure) {
        const offlineSession = getHydratedOfflineSession()
        if (offlineSession) {
          return offlineSession
        }
      }
      return UNAUTHENTICATED_SESSION
    } finally {
      setInFlightClientRouteSession(null)
    }
  })()

  setInFlightClientRouteSession(requestPromise)
  return requestPromise
}

/**
 * Centralized Root Route Guard executed by `src/routes/__root.tsx` `beforeLoad`.
 * Protects all 267+ UI routes, unknown 404 routes, and future modules by default.
 */
export async function enforceRootRouteGuard(params: {
  pathname: string
  searchStr?: string
  queryClient?: QueryClient
}): Promise<{ authSession: CurrentSessionResponse | null }> {
  const { pathname, searchStr, queryClient } = params

  if (isPublicAuthRoute(pathname)) {
    if (isLoginRoute(pathname)) {
      const session = await resolveRouteSession(queryClient)
      if (session.isAuthenticated) {
        throw redirect({
          to: getPostAuthHomePath(session) as never,
        })
      }
    }
    return { authSession: null }
  }

  const session = await resolveRouteSession(queryClient)

  if (!session.isAuthenticated) {
    throw redirect({
      to: '/auth/login',
      search: {
        redirect: buildSafeRedirectTarget(pathname, searchStr),
      },
    })
  }

  if (!isTenantAccessExemptRoute(pathname)) {
    const tenantCtx = session.tenantContext
    if (tenantCtx) {
      if (
        tenantCtx.userType === 'system_admin' &&
        !tenantCtx.supportSession &&
        !pathname.startsWith('/platform')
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
  }

  return { authSession: session }
}

/**
 * Route guard: Require authenticated active user session AND validated TenantContext
 */
export async function requireAuth(targetPath?: string) {
  const session = await resolveRouteSession()

  if (!session.isAuthenticated) {
    throw redirect({
      to: '/auth/login',
      search: {
        redirect: buildSafeRedirectTarget(
          targetPath || (typeof window !== 'undefined' ? window.location.pathname : '/'),
        ),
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
  const session = await resolveRouteSession()

  if (!session.isAuthenticated) {
    throw redirect({
      to: '/auth/login',
      search: {
        redirect: buildSafeRedirectTarget(
          targetPath ||
            (typeof window !== 'undefined' ? window.location.pathname : '/platform/tenants'),
        ),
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
