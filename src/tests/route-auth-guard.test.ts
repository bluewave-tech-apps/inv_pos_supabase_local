import fs from 'node:fs'
import path from 'node:path'
import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CurrentSessionResponse } from '@/modules/auth/types/auth.types'
import type { TenantContext } from '@/modules/tenant-context/types/tenant-context.types'

const { mockGetCurrentSessionServerFn, mockGetMyAuthorizationServerFn } = vi.hoisted(() => ({
  mockGetCurrentSessionServerFn: vi.fn<() => Promise<CurrentSessionResponse>>(),
  mockGetMyAuthorizationServerFn: vi.fn(),
}))

vi.mock('@/modules/auth/api/auth.server', () => ({
  getCurrentSessionServerFn: mockGetCurrentSessionServerFn,
  loginServerFn: vi.fn(),
  logoutServerFn: vi.fn(),
  forgotPasswordServerFn: vi.fn(),
  resetPasswordServerFn: vi.fn(),
}))

vi.mock('@/modules/rbac/services/authorization.server', () => ({
  getMyAuthorizationServerFn: mockGetMyAuthorizationServerFn,
}))

import {
  buildSafeRedirectTarget,
  enforceRootRouteGuard,
  getPostAuthHomePath,
  isLoginRoute,
  isMinimalChromeRoute,
  isPublicAuthRoute,
  isTenantAccessExemptRoute,
  isTenantStatusRoute,
} from '@/modules/rbac/utils/route-guards'

function createTenantContext(overrides: Partial<TenantContext> = {}): TenantContext {
  return {
    userType: 'tenant_user',
    authUserId: 'user-1',
    email: 'operator@company.com',
    tenantId: 'tenant-1',
    tenantCode: 'COMP-1',
    tenantName: 'Company One',
    schemaName: 'tenant_1',
    tenantOwnerId: null,
    accountStatus: 'active',
    accountStatusReason: null,
    subscription: null,
    supportSession: null,
    access: {
      canAccessApplication: true,
      decisionCode: 'ACCESS_GRANTED',
      redirectPath: null,
      reason: null,
      userMessage: null,
      resolvedAt: new Date().toISOString(),
    },
    ...overrides,
  }
}

function createAuthenticatedSession(
  tenantOverrides: Partial<TenantContext> = {},
): CurrentSessionResponse {
  return {
    isAuthenticated: true,
    user: {
      id: 'user-1',
      email: 'operator@company.com',
      emailConfirmedAt: '2026-01-01T00:00:00.000Z',
    },
    employee: null,
    tenantContext: createTenantContext(tenantOverrides),
  }
}

async function captureRedirect(fn: () => Promise<unknown>): Promise<{
  to?: string
  search?: Record<string, unknown>
} | null> {
  try {
    await fn()
    return null
  } catch (thrown: unknown) {
    if (thrown && typeof thrown === 'object') {
      const record = thrown as {
        options?: { to?: string; search?: Record<string, unknown> }
        to?: string
        search?: Record<string, unknown>
      }
      if (record.options) {
        return { to: record.options.to, search: record.options.search }
      }
      if (record.to) {
        return { to: record.to, search: record.search }
      }
    }
    throw thrown
  }
}

describe('Global Route Auth Guard & Chrome Isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Route Classification & Safe Redirect Helpers', () => {
    it('classifies public /auth/* routes accurately', () => {
      expect(isPublicAuthRoute('/auth/login')).toBe(true)
      expect(isPublicAuthRoute('/auth/login/')).toBe(true)
      expect(isPublicAuthRoute('/auth/forgot-password')).toBe(true)
      expect(isPublicAuthRoute('/auth/reset-password')).toBe(true)
      expect(isPublicAuthRoute('/auth/accept-invitation')).toBe(true)

      expect(isPublicAuthRoute('/')).toBe(false)
      expect(isPublicAuthRoute('/inventory')).toBe(false)
      expect(isPublicAuthRoute('/pos/login')).toBe(false)
      expect(isPublicAuthRoute('/tenant/suspended')).toBe(false)
      expect(isPublicAuthRoute('/unauthorized')).toBe(false)
    })

    it('identifies login, tenant status, exempt, and minimal-chrome routes', () => {
      expect(isLoginRoute('/auth/login')).toBe(true)
      expect(isLoginRoute('/auth/login/')).toBe(true)
      expect(isLoginRoute('/auth/reset-password')).toBe(false)

      expect(isTenantStatusRoute('/tenant/suspended')).toBe(true)
      expect(isTenantStatusRoute('/tenant/subscription-expired')).toBe(true)
      expect(isTenantStatusRoute('/inventory')).toBe(false)

      expect(isTenantAccessExemptRoute('/tenant/suspended')).toBe(true)
      expect(isTenantAccessExemptRoute('/unauthorized')).toBe(true)
      expect(isTenantAccessExemptRoute('/settings/subscription')).toBe(true)
      expect(isTenantAccessExemptRoute('/inventory')).toBe(false)

      expect(isMinimalChromeRoute('/auth/login')).toBe(true)
      expect(isMinimalChromeRoute('/tenant/suspended')).toBe(true)
      expect(isMinimalChromeRoute('/unauthorized')).toBe(false)
      expect(isMinimalChromeRoute('/')).toBe(false)
    })

    it('builds safe redirect targets and rejects open redirects or auth loops', () => {
      expect(buildSafeRedirectTarget('/inventory', '?tab=low')).toBe('/inventory?tab=low')
      expect(buildSafeRedirectTarget('/pos/orders/123', '')).toBe('/pos/orders/123')
      expect(buildSafeRedirectTarget('//evil.example.com')).toBe('/')
      expect(buildSafeRedirectTarget('https://evil.example.com')).toBe('/')
      expect(buildSafeRedirectTarget('/auth/login', '?redirect=/')).toBe('/')
    })

    it('resolves post-auth home destination by userType and tenant access', () => {
      expect(getPostAuthHomePath(createAuthenticatedSession())).toBe('/')
      expect(
        getPostAuthHomePath(createAuthenticatedSession({ userType: 'system_admin' })),
      ).toBe('/platform/tenants')
      expect(
        getPostAuthHomePath(
          createAuthenticatedSession({
            access: {
              canAccessApplication: false,
              decisionCode: 'TENANT_SUSPENDED',
              redirectPath: '/tenant/suspended',
              reason: null,
              userMessage: null,
              resolvedAt: new Date().toISOString(),
            },
          }),
        ),
      ).toBe('/tenant/suspended')
    })
  })

  describe('enforceRootRouteGuard', () => {
    it('redirects unauthenticated requests across protected, tenant, unauthorized, and 404 routes to /auth/login', async () => {
      mockGetCurrentSessionServerFn.mockResolvedValue({
        user: null,
        employee: null,
        tenantContext: null,
        isAuthenticated: false,
        errorCode: 'UNAUTHENTICATED',
      })

      const protectedPaths = [
        { pathname: '/', searchStr: '' },
        { pathname: '/inventory', searchStr: '?warehouse=main' },
        { pathname: '/pos', searchStr: '' },
        { pathname: '/sales/orders', searchStr: '' },
        { pathname: '/customers', searchStr: '' },
        { pathname: '/suppliers', searchStr: '' },
        { pathname: '/admin', searchStr: '' },
        { pathname: '/tenant/suspended', searchStr: '' },
        { pathname: '/unauthorized', searchStr: '' },
        { pathname: '/non-existent-route-404', searchStr: '' },
      ]

      for (const target of protectedPaths) {
        const queryClient = new QueryClient()
        const result = await captureRedirect(() =>
          enforceRootRouteGuard({
            pathname: target.pathname,
            searchStr: target.searchStr,
            queryClient,
          }),
        )
        expect(result).toEqual({
          to: '/auth/login',
          search: {
            redirect: `${target.pathname}${target.searchStr}`,
          },
        })
      }
    })

    it('allows unauthenticated access to public /auth/* routes', async () => {
      mockGetCurrentSessionServerFn.mockResolvedValue({
        user: null,
        employee: null,
        tenantContext: null,
        isAuthenticated: false,
        errorCode: 'UNAUTHENTICATED',
      })

      const publicRoutes = [
        '/auth/login',
        '/auth/forgot-password',
        '/auth/reset-password',
        '/auth/accept-invitation',
      ]

      for (const pathname of publicRoutes) {
        const result = await enforceRootRouteGuard({
          pathname,
          queryClient: new QueryClient(),
        })
        expect(result).toEqual({ authSession: null })
      }
    })

    it('redirects an already-authenticated user away from /auth/login to their home route', async () => {
      mockGetCurrentSessionServerFn.mockResolvedValue(createAuthenticatedSession())

      const result = await captureRedirect(() =>
        enforceRootRouteGuard({
          pathname: '/auth/login',
          queryClient: new QueryClient(),
        }),
      )
      expect(result?.to).toBe('/')
    })

    it('does not bounce authenticated users away from /auth/reset-password', async () => {
      mockGetCurrentSessionServerFn.mockResolvedValue(createAuthenticatedSession())

      const result = await enforceRootRouteGuard({
        pathname: '/auth/reset-password',
        queryClient: new QueryClient(),
      })
      expect(result).toEqual({ authSession: null })
    })

    it('enforces platform-admin and suspended-tenant redirects without creating redirect loops', async () => {
      mockGetCurrentSessionServerFn.mockResolvedValue(
        createAuthenticatedSession({ userType: 'system_admin', supportSession: null }),
      )

      const adminRedirect = await captureRedirect(() =>
        enforceRootRouteGuard({
          pathname: '/inventory',
          queryClient: new QueryClient(),
        }),
      )
      expect(adminRedirect?.to).toBe('/platform/tenants')

      const adminAllowed = await enforceRootRouteGuard({
        pathname: '/platform/tenants',
        queryClient: new QueryClient(),
      })
      expect(adminAllowed.authSession?.isAuthenticated).toBe(true)

      mockGetCurrentSessionServerFn.mockResolvedValue(
        createAuthenticatedSession({
          access: {
            canAccessApplication: false,
            decisionCode: 'TENANT_SUSPENDED',
            redirectPath: '/tenant/suspended',
            reason: 'Account suspended',
            userMessage: null,
            resolvedAt: new Date().toISOString(),
          },
        }),
      )

      const suspendedRedirect = await captureRedirect(() =>
        enforceRootRouteGuard({
          pathname: '/inventory',
          queryClient: new QueryClient(),
        }),
      )
      expect(suspendedRedirect?.to).toBe('/tenant/suspended')

      const statusAllowed = await enforceRootRouteGuard({
        pathname: '/tenant/suspended',
        queryClient: new QueryClient(),
      })
      expect(statusAllowed.authSession?.isAuthenticated).toBe(true)

      const subscriptionAllowed = await enforceRootRouteGuard({
        pathname: '/settings/subscription',
        queryClient: new QueryClient(),
      })
      expect(subscriptionAllowed.authSession?.isAuthenticated).toBe(true)
    })
  })

  describe('Static Layout, Command Search, and Locale Verification', () => {
    const rootDir = process.cwd()

    it('wires enforceRootRouteGuard into __root.tsx beforeLoad without extra exports', () => {
      const rootSource = fs.readFileSync(
        path.join(rootDir, 'src/routes/__root.tsx'),
        'utf-8',
      )
      expect(rootSource).toContain('enforceRootRouteGuard')
      expect(rootSource).toContain('beforeLoad:')
    })

    it('gates AppNavbar, AppSidebar, CommandSearchDialog, and blur-lock overlay in AppLayout.tsx', () => {
      const layoutSource = fs.readFileSync(
        path.join(rootDir, 'src/components/layout/AppLayout.tsx'),
        'utf-8',
      )
      expect(layoutSource).toContain('showAppChrome')
      expect(layoutSource).toContain('AuthMinimalBar')
      expect(layoutSource).toContain('shouldBlurAndLock')
      expect(layoutSource).toContain('blur-md')
      expect(layoutSource).toContain('pointer-events-none')
      expect(layoutSource).toContain('showAppChrome &&')
    })

    it('gates Ctrl+K listener and dialog rendering on isAuthenticated in CommandSearchDialog.tsx', () => {
      const commandSource = fs.readFileSync(
        path.join(rootDir, 'src/components/layout/CommandSearchDialog.tsx'),
        'utf-8',
      )
      expect(commandSource).toContain('if (!isAuthenticated)')
      expect(commandSource).toContain('return null')
    })

    it('has symmetrical guard translation keys in en/auth.json and ar/auth.json', () => {
      const enAuth = JSON.parse(
        fs.readFileSync(path.join(rootDir, 'src/locales/en/auth.json'), 'utf-8'),
      ) as { guard?: Record<string, string> }
      const arAuth = JSON.parse(
        fs.readFileSync(path.join(rootDir, 'src/locales/ar/auth.json'), 'utf-8'),
      ) as { guard?: Record<string, string> }

      expect(enAuth.guard).toBeDefined()
      expect(arAuth.guard).toBeDefined()
      expect(Object.keys(enAuth.guard ?? {}).sort()).toEqual(
        Object.keys(arAuth.guard ?? {}).sort(),
      )
      for (const key of Object.keys(enAuth.guard ?? {})) {
        expect(enAuth.guard?.[key]?.trim().length).toBeGreaterThan(0)
        expect(arAuth.guard?.[key]?.trim().length).toBeGreaterThan(0)
      }
    })
  })
})
