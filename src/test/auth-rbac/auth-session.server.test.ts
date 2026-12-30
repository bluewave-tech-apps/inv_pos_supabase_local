import { describe, it, expect, vi, beforeEach } from 'vitest'

const {
  mockFindUnique,
  mockFindFirst,
  mockEmployeeUpdate,
  mockSignInWithPassword,
  mockUpdateUser,
  mockGetUser,
  mockCookieGetUser,
  mockCookieSignOut,
  mockAdminUpdateUserById,
  mockGetSupabaseAdmin,
  mockLogSecurityEvent,
  mockResetPasswordForEmail,
  mockResolveTenantContext,
  mockBindTenantContext,
  mockClearRequestMemoizedTenantContext,
  mockQueryBluewaveCore,
} = vi.hoisted(() => ({
  mockFindUnique: vi.fn(),
  mockFindFirst: vi.fn(),
  mockEmployeeUpdate: vi.fn(),
  mockSignInWithPassword: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockGetUser: vi.fn(),
  mockCookieGetUser: vi.fn(),
  mockCookieSignOut: vi.fn(),
  mockAdminUpdateUserById: vi.fn(),
  mockGetSupabaseAdmin: vi.fn(),
  mockLogSecurityEvent: vi.fn(),
  mockResetPasswordForEmail: vi.fn(),
  mockResolveTenantContext: vi.fn(),
  mockBindTenantContext: vi.fn(),
  mockClearRequestMemoizedTenantContext: vi.fn(),
  mockQueryBluewaveCore: vi.fn(),
}))

vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validatorFn: ((input: unknown) => unknown) | undefined
    const builder = {
      validator(fn: (input: unknown) => unknown) {
        validatorFn = fn
        return builder
      },
      handler(fn: (ctx: { data: any }) => Promise<unknown>) {
        return async (opts?: { data?: unknown }) => {
          const data = validatorFn ? validatorFn(opts?.data) : opts?.data
          return fn({ data })
        }
      },
    }
    return builder
  },
}))

vi.mock('@tanstack/react-start/server', () => ({
  getRequest: () =>
    new Request('http://localhost:3055/api/auth', {
      headers: {
        'x-forwarded-for': '203.0.113.10',
        'user-agent': 'Vitest-Agent/1.0',
      },
    }),
}))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    employee: {
      findUnique: mockFindUnique,
      findFirst: mockFindFirst,
      update: mockEmployeeUpdate,
    },
  },
}))

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      updateUser: mockUpdateUser,
      getUser: mockGetUser,
      resetPasswordForEmail: mockResetPasswordForEmail,
    },
  }),
  createCookieSupabaseClient: () => ({
    auth: {
      getUser: mockCookieGetUser,
      signOut: mockCookieSignOut,
    },
  }),
}))

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: mockGetSupabaseAdmin,
}))

vi.mock('@/modules/rbac/services/audit.server', () => ({
  logSecurityEvent: mockLogSecurityEvent,
}))

vi.mock('@/modules/tenant-context/services/tenant-context-resolver.server', () => ({
  resolveTenantContext: mockResolveTenantContext,
  sanitizeTenantContextForClient: (ctx: unknown) => ctx,
}))

vi.mock('@/lib/db/tenant-request-store.server', () => ({
  bindTenantContextToCurrentRequest: mockBindTenantContext,
  clearRequestMemoizedTenantContext: mockClearRequestMemoizedTenantContext,
}))

vi.mock('@/lib/db/tenant-db.server', () => ({
  queryBluewaveCore: mockQueryBluewaveCore,
}))

import { findEmployeeForAuthUser } from '@/modules/auth/services/auth-session.server'
import {
  getCurrentSessionServerFn,
  loginServerFn,
  completeFirstLoginPasswordChangeServerFn,
  resetPasswordServerFn,
  logoutServerFn,
  forgotPasswordServerFn,
} from '@/modules/auth/api/auth.server'

const VALID_UUID = '11111111-1111-4111-8111-111111111111'
const TEST_TENANT_ID = '659d3737-9b56-4e5e-a93e-7a85715c1b93'

function makeActiveTenantContext(overrides: Record<string, unknown> = {}) {
  return {
    userId: VALID_UUID,
    userType: 'tenant_owner',
    tenantId: TEST_TENANT_ID,
    parentTenantId: TEST_TENANT_ID,
    tenantOwnerId: VALID_UUID,
    tenantCode: 'BW-T-TEST-01',
    tenantName: 'Acme Test',
    companyId: '1',
    schemaName: 'tenant_acme_test',
    deploymentMode: 'dedicated_schema',
    accountStatus: 'active',
    accountStatusReason: null,
    provisioningStatus: 'active',
    provisioningError: null,
    notifyStaffOperationalAlerts: true,
    expiryWarningDays: [7, 3, 0],
    subscription: null,
    supportSession: null,
    platformRoles: [],
    platformPermissions: [],
    access: {
      authenticated: true,
      tenantValidated: true,
      schemaValidated: true,
      subscriptionValidated: true,
      canAccessApplication: true,
      decisionCode: 'ALLOWED',
      redirectPath: null,
      userMessage: 'Subscription is active.',
    },
    resolvedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  }
}

function makeEmployeeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 42n,
    authUserId: VALID_UUID,
    employeeNumber: 'EMP-042',
    firstName: 'Sara',
    lastName: 'Hassan',
    email: 'sara@company.com',
    jobTitle: 'Cashier',
    departmentId: 3n,
    primaryBranchId: 7n,
    status: 'ACTIVE',
    isPasswordChanged: true,
    joinedAt: new Date('2026-01-01T00:00:00Z'),
    department: { id: 3n, name: 'Sales' },
    primaryBranch: { id: 7n, name: 'Main Branch', companyId: 1n },
    ...overrides,
  }
}

describe('Auth Session Service & Server Functions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockLogSecurityEvent.mockResolvedValue({ id: '1', success: true })
    mockCookieSignOut.mockResolvedValue({ error: null })
    mockQueryBluewaveCore.mockResolvedValue({ rows: [] })
    mockResolveTenantContext.mockResolvedValue(makeActiveTenantContext())
    mockGetSupabaseAdmin.mockImplementation(() => ({
      auth: {
        admin: {
          updateUserById: mockAdminUpdateUserById,
        },
      },
    }))
  })

  describe('findEmployeeForAuthUser', () => {
    it('skips findUnique for invalid non-UUID authUserId and falls back to case-insensitive unlinked email', async () => {
      mockFindFirst.mockResolvedValue(makeEmployeeRow({ authUserId: null }))

      const result = await findEmployeeForAuthUser('not-a-uuid', 'Sara@Company.com')

      expect(mockFindUnique).not.toHaveBeenCalled()
      expect(mockFindFirst).toHaveBeenCalledWith({
        where: {
          email: { equals: 'Sara@Company.com', mode: 'insensitive' },
          authUserId: null,
        },
        include: expect.any(Object),
      })
      expect(result?.id).toBe(42n)
    })

    it('prioritizes exact authUserId match and does not query email when found', async () => {
      mockFindUnique.mockResolvedValue(makeEmployeeRow())

      const result = await findEmployeeForAuthUser(VALID_UUID, 'sara@company.com')

      expect(mockFindUnique).toHaveBeenCalledTimes(1)
      expect(mockFindFirst).not.toHaveBeenCalled()
      expect(result?.id).toBe(42n)
    })
  })

  describe('getCurrentSessionServerFn', () => {
    it('returns DATABASE_UNAVAILABLE without throwing when Prisma lookup fails', async () => {
      mockGetUser.mockResolvedValue({
        data: {
          user: {
            id: VALID_UUID,
            email: 'sara@company.com',
            email_confirmed_at: '2026-01-01T00:00:00Z',
          },
        },
        error: null,
      })
      mockFindUnique.mockRejectedValue(
        Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:6433'), {
          code: 'ECONNREFUSED',
        }),
      )

      const res = await getCurrentSessionServerFn()

      expect(res.isAuthenticated).toBe(false)
      expect(res.errorCode).toBe('DATABASE_UNAVAILABLE')
      expect(res.user?.id).toBe(VALID_UUID)
      expect(res.employee).toBeNull()
    })

    it.each(['DEACTIVATED', 'SUSPENDED', 'BLOCKED', 'DRAFT'])(
      'rejects %s employee session and clears SSR cookies',
      async (status) => {
        mockGetUser.mockResolvedValue({
          data: {
            user: {
              id: VALID_UUID,
              email: 'sara@company.com',
              email_confirmed_at: '2026-01-01T00:00:00Z',
            },
          },
          error: null,
        })
        mockFindUnique.mockResolvedValue(makeEmployeeRow({ status }))

        const res = await getCurrentSessionServerFn()

        expect(res.isAuthenticated).toBe(false)
        expect(res.errorCode).toBe('ACCOUNT_DISABLED')
        expect(res.user).toBeNull()
        expect(mockCookieSignOut).toHaveBeenCalledTimes(1)
      },
    )

    it('returns authenticated employee profile including companyId for ACTIVE employee', async () => {
      mockGetUser.mockResolvedValue({
        data: {
          user: {
            id: VALID_UUID,
            email: 'sara@company.com',
            email_confirmed_at: '2026-01-01T00:00:00Z',
          },
        },
        error: null,
      })
      mockFindUnique.mockResolvedValue(makeEmployeeRow({ status: 'ACTIVE' }))

      const res = await getCurrentSessionServerFn()

      expect(res.isAuthenticated).toBe(true)
      expect(res.employee?.companyId).toBe('1')
      expect(res.employee?.status).toBe('ACTIVE')
    })
  })

  describe('loginServerFn', () => {
    it('blocks DEACTIVATED/DRAFT unlinked employees BEFORE linking and clears SSR cookies', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: {
          user: {
            id: VALID_UUID,
            email: 'sara@company.com',
            email_confirmed_at: '2026-01-01T00:00:00Z',
          },
          session: {
            access_token: 'tok',
            refresh_token: 'ref',
            expires_at: 9999999999,
          },
        },
        error: null,
      })
      mockFindUnique.mockResolvedValue(null)
      mockFindFirst.mockResolvedValue(
        makeEmployeeRow({ authUserId: null, status: 'DRAFT' }),
      )

      const res = await loginServerFn({
        data: {
          email: 'sara@company.com',
          password: 'Password@123',
          rememberMe: false,
        },
      })

      expect(res.success).toBe(false)
      expect(mockEmployeeUpdate).not.toHaveBeenCalled()
      expect(mockCookieSignOut).toHaveBeenCalledTimes(1)
    })

    it('returns updated ACTIVE status after linking an INVITED employee', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: {
          user: {
            id: VALID_UUID,
            email: 'sara@company.com',
            email_confirmed_at: '2026-01-01T00:00:00Z',
          },
          session: {
            access_token: 'tok',
            refresh_token: 'ref',
            expires_at: 9999999999,
          },
        },
        error: null,
      })
      mockFindUnique.mockResolvedValue(null)
      mockFindFirst.mockResolvedValue(
        makeEmployeeRow({ authUserId: null, status: 'INVITED', joinedAt: null }),
      )
      mockEmployeeUpdate.mockResolvedValue(
        makeEmployeeRow({ authUserId: VALID_UUID, status: 'ACTIVE' }),
      )

      const res = await loginServerFn({
        data: {
          email: 'sara@company.com',
          password: 'Password@123',
          rememberMe: false,
        },
      })

      expect(res.success).toBe(true)
      expect(res.employeeProfile?.status).toBe('ACTIVE')
      expect(mockEmployeeUpdate).toHaveBeenCalledTimes(1)
    })

    it('clears SSR cookies and returns safe error when Prisma fails during login', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: {
          user: {
            id: VALID_UUID,
            email: 'sara@company.com',
            email_confirmed_at: '2026-01-01T00:00:00Z',
          },
          session: { access_token: 'tok', refresh_token: 'ref' },
        },
        error: null,
      })
      mockFindUnique.mockRejectedValue(new Error('ECONNREFUSED 127.0.0.1:6433'))

      const res = await loginServerFn({
        data: {
          email: 'sara@company.com',
          password: 'Password@123',
          rememberMe: false,
        },
      })

      expect(res.success).toBe(false)
      expect(res.message).not.toContain('6433')
      expect(mockCookieSignOut).toHaveBeenCalledTimes(1)
    })

    it('clears SSR cookies and returns clean failure when resolveTenantContext returns SYSTEM_ERROR', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: {
          user: {
            id: VALID_UUID,
            email: 'sara@company.com',
            email_confirmed_at: '2026-01-01T00:00:00Z',
          },
          session: {
            access_token: 'tok',
            refresh_token: 'ref',
            expires_at: 9999999999,
          },
        },
        error: null,
      })
      mockResolveTenantContext.mockResolvedValue(
        makeActiveTenantContext({
          tenantId: null,
          schemaName: null,
          accountStatus: 'error',
          access: {
            authenticated: true,
            tenantValidated: false,
            schemaValidated: false,
            subscriptionValidated: false,
            canAccessApplication: false,
            decisionCode: 'SYSTEM_ERROR',
            redirectPath: '/tenant/error',
            userMessage:
              'Unable to verify workspace status due to a temporary service error. Please retry.',
          },
        }),
      )

      const res = await loginServerFn({
        data: {
          email: 'sara@company.com',
          password: 'Password@123',
          rememberMe: false,
        },
      })

      expect(res.success).toBe(false)
      expect(res.session).toBeNull()
      expect(res.employeeProfile).toBeNull()
      expect(res.message).toContain('temporary service error')
      expect(mockCookieSignOut).toHaveBeenCalledTimes(1)
      expect(mockFindUnique).not.toHaveBeenCalled()
    })

    it('preserves session and tenantContext for genuine non-error workspace statuses like TENANT_PENDING_APPROVAL', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: {
          user: {
            id: VALID_UUID,
            email: 'sara@company.com',
            email_confirmed_at: '2026-01-01T00:00:00Z',
          },
          session: {
            access_token: 'tok',
            refresh_token: 'ref',
            expires_at: 9999999999,
          },
        },
        error: null,
      })
      mockResolveTenantContext.mockResolvedValue(
        makeActiveTenantContext({
          accountStatus: 'pending',
          access: {
            authenticated: true,
            tenantValidated: false,
            schemaValidated: false,
            subscriptionValidated: false,
            canAccessApplication: false,
            decisionCode: 'TENANT_PENDING_APPROVAL',
            redirectPath: '/tenant/pending',
            userMessage: 'Your workspace registration is pending final approval.',
          },
        }),
      )

      const res = await loginServerFn({
        data: {
          email: 'sara@company.com',
          password: 'Password@123',
          rememberMe: false,
        },
      })

      expect(res.success).toBe(true)
      expect(res.session).not.toBeNull()
      expect(res.tenantContext?.access.decisionCode).toBe('TENANT_PENDING_APPROVAL')
      expect(mockCookieSignOut).not.toHaveBeenCalled()
    })
  })

  describe('completeFirstLoginPasswordChangeServerFn', () => {
    it('rejects DEACTIVATED employee BEFORE calling Supabase Admin updateUserById', async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_UUID, email: 'sara@company.com' } },
        error: null,
      })
      mockFindUnique.mockResolvedValue(
        makeEmployeeRow({ status: 'DEACTIVATED' }),
      )

      const res = await completeFirstLoginPasswordChangeServerFn({
        data: { newPassword: 'Strong@Password123' },
      })

      expect(res.success).toBe(false)
      expect(mockAdminUpdateUserById).not.toHaveBeenCalled()
      expect(mockCookieSignOut).toHaveBeenCalledTimes(1)
    })

    it('sanitizes unexpected errors and never leaks raw internal messages', async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_UUID, email: 'sara@company.com' } },
        error: null,
      })
      mockFindUnique.mockRejectedValue(
        new Error('FATAL: password authentication failed for user "postgres"'),
      )

      const res = await completeFirstLoginPasswordChangeServerFn({
        data: { newPassword: 'Strong@Password123' },
      })

      expect(res.success).toBe(false)
      expect(res.message).not.toContain('postgres')
      expect(mockAdminUpdateUserById).not.toHaveBeenCalled()
    })

    it('updates password via Admin API, activates INVITED employee, and logs audit event on success', async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_UUID, email: 'sara@company.com' } },
        error: null,
      })
      mockFindUnique.mockResolvedValue(
        makeEmployeeRow({
          status: 'INVITED',
          isPasswordChanged: false,
          joinedAt: null,
        }),
      )
      mockAdminUpdateUserById.mockResolvedValue({ data: { user: { id: VALID_UUID } }, error: null })
      mockEmployeeUpdate.mockResolvedValue(
        makeEmployeeRow({ status: 'ACTIVE', isPasswordChanged: true }),
      )

      const res = await completeFirstLoginPasswordChangeServerFn({
        data: { newPassword: 'Strong@Password123' },
      })

      expect(res).toEqual({
        success: true,
        message: 'Password updated successfully.',
        tenantContext: expect.objectContaining({
          tenantId: TEST_TENANT_ID,
          schemaName: 'tenant_acme_test',
        }),
      })
      expect(mockResolveTenantContext).toHaveBeenCalledWith(
        expect.objectContaining({
          authUserId: VALID_UUID,
          email: 'sara@company.com',
          bypassCache: true,
        }),
      )
      expect(mockBindTenantContext).toHaveBeenCalledWith(
        expect.objectContaining({ schemaName: 'tenant_acme_test' }),
      )
      expect(mockBindTenantContext.mock.invocationCallOrder[0]).toBeLessThan(
        mockFindUnique.mock.invocationCallOrder[0],
      )
      expect(mockAdminUpdateUserById).toHaveBeenCalledWith(VALID_UUID, {
        password: 'Strong@Password123',
      })
      expect(mockEmployeeUpdate).toHaveBeenCalledWith({
        where: { id: 42n },
        data: {
          authUserId: VALID_UUID,
          parentTenantId: TEST_TENANT_ID,
          isPasswordChanged: true,
          status: 'ACTIVE',
          joinedAt: expect.any(Date),
        },
      })
      expect(mockQueryBluewaveCore).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO bluewave_core.tenant_users'),
        [VALID_UUID, TEST_TENANT_ID, 'tenant_owner', '42', 'sara@company.com'],
      )
      expect(mockLogSecurityEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorAuthId: VALID_UUID,
          actorEmployeeId: 42n,
          eventType: 'PASSWORD_INITIAL_CHANGE_COMPLETED',
          targetEntityType: 'EMPLOYEE',
          targetEntityId: '42',
          targetEmployeeId: 42n,
        }),
      )
    })

    it('fails closed and blocks password update when tenant subscription is expired/inactive', async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_UUID, email: 'sara@company.com' } },
        error: null,
      })
      mockResolveTenantContext.mockResolvedValue(
        makeActiveTenantContext({
          access: {
            authenticated: true,
            tenantValidated: true,
            schemaValidated: true,
            subscriptionValidated: false,
            canAccessApplication: false,
            decisionCode: 'SUBSCRIPTION_EXPIRED',
            redirectPath: '/tenant/subscription-expired',
            userMessage: 'Your subscription expired.',
          },
        }),
      )

      const res = await completeFirstLoginPasswordChangeServerFn({
        data: { newPassword: 'Strong@Password123' },
      })

      expect(res.success).toBe(false)
      expect(res.message).toBe('Your subscription expired.')
      expect((res as { decisionCode?: string }).decisionCode).toBe('SUBSCRIPTION_EXPIRED')
      expect(mockFindUnique).not.toHaveBeenCalled()
      expect(mockAdminUpdateUserById).not.toHaveBeenCalled()
    })

    it('logs SUPABASE_ADMIN_NOT_CONFIGURED and returns sanitized message when getSupabaseAdmin throws config error', async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_UUID, email: 'sara@company.com' } },
        error: null,
      })
      mockFindUnique.mockResolvedValue(
        makeEmployeeRow({ status: 'ACTIVE', isPasswordChanged: false }),
      )
      const configError = Object.assign(
        new Error('SUPABASE_SERVICE_ROLE_KEY missing: internal-secret-hint'),
        {
          name: 'SupabaseAdminConfigError',
          code: 'SUPABASE_ADMIN_NOT_CONFIGURED',
        },
      )
      mockGetSupabaseAdmin.mockImplementation(() => {
        throw configError
      })
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      try {
        const res = await completeFirstLoginPasswordChangeServerFn({
          data: { newPassword: 'Strong@Password123' },
        })

        expect(res).toEqual({
          success: false,
          message:
            'Unable to complete password update due to a server error. Please try again.',
        })
        expect(res.message).not.toContain('internal-secret-hint')
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          '[completeFirstLoginPasswordChangeServerFn] Error:',
          {
            name: 'SupabaseAdminConfigError',
            code: 'SUPABASE_ADMIN_NOT_CONFIGURED',
          },
        )
        expect(mockEmployeeUpdate).not.toHaveBeenCalled()
      } finally {
        consoleErrorSpy.mockRestore()
      }
    })
  })

  describe('resetPasswordServerFn', () => {
    it('binds dedicated tenant schema before updating employee and rejects inactive subscriptions', async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_UUID, email: 'sara@company.com' } },
        error: null,
      })
      mockUpdateUser.mockResolvedValue({ data: { user: { id: VALID_UUID } }, error: null })
      mockFindUnique.mockResolvedValue(makeEmployeeRow({ isPasswordChanged: false }))
      mockEmployeeUpdate.mockResolvedValue(makeEmployeeRow({ isPasswordChanged: true }))

      const okRes = await resetPasswordServerFn({
        data: { newPassword: 'Strong@Password123', confirmPassword: 'Strong@Password123' },
      })

      expect(okRes.success).toBe(true)
      expect(mockBindTenantContext).toHaveBeenCalledWith(
        expect.objectContaining({ schemaName: 'tenant_acme_test' }),
      )
      expect(mockBindTenantContext.mock.invocationCallOrder[0]).toBeLessThan(
        mockFindUnique.mock.invocationCallOrder[0],
      )

      vi.clearAllMocks()
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_UUID, email: 'sara@company.com' } },
        error: null,
      })
      mockResolveTenantContext.mockResolvedValue(
        makeActiveTenantContext({
          access: {
            authenticated: true,
            tenantValidated: true,
            schemaValidated: true,
            subscriptionValidated: false,
            canAccessApplication: false,
            decisionCode: 'SUBSCRIPTION_REQUIRED',
            redirectPath: '/tenant/subscription-required',
            userMessage: 'An active subscription is required to access this workspace.',
          },
        }),
      )

      const blockedRes = await resetPasswordServerFn({
        data: { newPassword: 'Strong@Password123', confirmPassword: 'Strong@Password123' },
      })

      expect(blockedRes.success).toBe(false)
      expect(mockUpdateUser).not.toHaveBeenCalled()
    })
  })

  describe('logoutServerFn & forgotPasswordServerFn', () => {
    it('resolves actor BEFORE signing out during logoutServerFn', async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: VALID_UUID, email: 'sara@company.com' } },
        error: null,
      })
      mockFindUnique.mockResolvedValue(makeEmployeeRow())

      const res = await logoutServerFn()

      expect(res.success).toBe(true)
      expect(mockCookieSignOut).toHaveBeenCalledTimes(1)
      expect(mockLogSecurityEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorAuthId: VALID_UUID,
          actorEmployeeId: 42n,
          eventType: 'AUTH_LOGOUT',
          ipAddress: '203.0.113.10',
        }),
      )
    })

    it('skips audit success event when resetPasswordForEmail returns an error object', async () => {
      mockResetPasswordForEmail.mockResolvedValue({
        data: {},
        error: { message: 'rate limit exceeded' },
      })

      const res = await forgotPasswordServerFn({
        data: { email: 'sara@company.com' },
      })

      expect(res.success).toBe(true)
      expect(mockLogSecurityEvent).not.toHaveBeenCalled()
    })
  })
})
