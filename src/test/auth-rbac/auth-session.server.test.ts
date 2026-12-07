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

import { findEmployeeForAuthUser } from '@/modules/auth/services/auth-session.server'
import {
  getCurrentSessionServerFn,
  loginServerFn,
  completeFirstLoginPasswordChangeServerFn,
  logoutServerFn,
  forgotPasswordServerFn,
} from '@/modules/auth/api/auth.server'

const VALID_UUID = '11111111-1111-4111-8111-111111111111'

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
      })
      expect(mockAdminUpdateUserById).toHaveBeenCalledWith(VALID_UUID, {
        password: 'Strong@Password123',
      })
      expect(mockEmployeeUpdate).toHaveBeenCalledWith({
        where: { id: 42n },
        data: {
          authUserId: VALID_UUID,
          isPasswordChanged: true,
          status: 'ACTIVE',
          joinedAt: expect.any(Date),
        },
      })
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
