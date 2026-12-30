/**
 * Authentication Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/auth/api/auth.server
 *
 * IMPORTANT: Only export `createServerFn` functions from this file so TanStack
 * Start strips all Prisma/Node server dependencies from client bundles.
 */

import { createServerFn } from '@tanstack/react-start'
import {
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  completeFirstLoginPasswordSchema,
} from '../schemas/auth.schema'
import { prisma } from '@/lib/db/prisma'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import { enforceAuthRateLimit } from '@/lib/rate-limit/middleware.server'
import {
  bindTenantContextToCurrentRequest,
  clearRequestMemoizedTenantContext,
} from '@/lib/db/tenant-request-store.server'
import { logSecurityEvent } from '@/modules/rbac/services/audit.server'
import {
  resolveTenantContext,
  sanitizeTenantContextForClient,
} from '@/modules/tenant-context/services/tenant-context-resolver.server'
import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import {
  EMPLOYEE_PROFILE_INCLUDE,
  extractRequestAuditContext,
  findEmployeeForAuthUser,
  formatSanitizedDatabaseError,
  isBlockedEmployeeStatus,
  isLoginDisallowedEmployeeStatus,
  mapEmployeeToAuthProfile,
  resolveAuthenticatedUser,
  signOutCurrentRequestSession,
} from '../services/auth-session.server'
import type {
  AuthSessionResponse,
  CurrentSessionResponse,
} from '../types/auth.types'
import type { TenantContext } from '@/modules/tenant-context/types/tenant-context.types'

async function syncTenantUserEmployeeLink(params: {
  tenantContext: TenantContext
  authUserId: string
  employeeId: bigint
  email: string
}): Promise<void> {
  if (!params.tenantContext.tenantId) return
  await queryBluewaveCore(
    `INSERT INTO bluewave_core.tenant_users (
       auth_user_id, parent_tenant_id, user_type, external_employee_id, email, status
     )
     VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'active')
     ON CONFLICT (auth_user_id) DO UPDATE
       SET external_employee_id = EXCLUDED.external_employee_id,
           status = 'active',
           updated_at = now()`,
    [
      params.authUserId,
      params.tenantContext.tenantId,
      params.tenantContext.tenantOwnerId === params.authUserId
        ? 'tenant_owner'
        : 'tenant_user',
      params.employeeId.toString(),
      params.email.toLowerCase(),
    ],
  ).catch(() => {})
}

/**
 * Server function: Authenticate user with Supabase Auth & link Employee profile
 */
export const loginServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => loginSchema.parse(data))
  .handler(async ({ data }): Promise<AuthSessionResponse> => {
    const { ipAddress, userAgent } = extractRequestAuditContext()

    const rateDecision = await enforceAuthRateLimit({
      action: 'login',
      ipAddress,
      identifier: data.email,
      userAgent,
    })
    if (!rateDecision.allowed) {
      return {
        success: false,
        rateLimited: true,
        retryAfterSeconds: rateDecision.retryAfterSeconds,
        message: `Too many sign-in attempts. Please wait ${rateDecision.retryAfterSeconds} seconds before trying again.`,
        session: null,
        employeeProfile: null,
      }
    }

    try {
      const supabase = createServerSupabaseClient()

      // 1. Authenticate with Supabase Auth
      const { data: authData, error: authError } =
        await supabase.auth.signInWithPassword({
          email: data.email,
          password: data.password,
        })

      if (authError || !authData.user) {
        await logSecurityEvent({
          eventType: 'AUTH_LOGIN_FAILED',
          targetEntityType: 'AUTH',
          targetEntityId: data.email,
          ipAddress,
          userAgent,
          reason: authError?.message || 'Invalid credentials',
        })

        return {
          success: false,
          message: authError?.message || 'Invalid email or password',
          session: null,
          employeeProfile: null,
        }
      }

      const authUser = authData.user

      // 2. Resolve centralized TenantContext before loading tenant-scoped employee data
      const tenantContext = await resolveTenantContext({
        authUserId: authUser.id,
        email: authUser.email,
        emailConfirmed: Boolean(authUser.email_confirmed_at),
        bypassCache: true,
      })
      bindTenantContextToCurrentRequest(tenantContext)

      const sessionPayload = authData.session
        ? {
            accessToken: authData.session.access_token,
            refreshToken: authData.session.refresh_token,
            expiresAt:
              authData.session.expires_at || Math.floor(Date.now() / 1000) + 3600,
            user: {
              id: authUser.id,
              email: authUser.email || '',
              emailConfirmedAt: authUser.email_confirmed_at || null,
            },
          }
        : null

      // 2A. System administrators do not require a tenant employee record
      if (tenantContext.userType === 'system_admin' && !tenantContext.supportSession) {
        await logSecurityEvent({
          actorAuthId: authUser.id,
          actorEmployeeId: null,
          eventType: 'AUTH_LOGIN_SUCCESS',
          targetEntityType: 'AUTH',
          targetEntityId: authUser.id,
          targetEmployeeId: null,
          ipAddress,
          userAgent,
          reason: 'Platform administrator signed in successfully',
        })

        return {
          success: true,
          message: 'Sign in successful',
          session: sessionPayload,
          employeeProfile: null,
          tenantContext: sanitizeTenantContextForClient(tenantContext),
        }
      }

      // 2B. Reject login cleanly on transient control-plane DB errors instead of opening a partial session
      if (tenantContext.access.decisionCode === 'SYSTEM_ERROR') {
        await signOutCurrentRequestSession()
        await logSecurityEvent({
          actorAuthId: authUser.id,
          actorEmployeeId: null,
          eventType: 'AUTH_LOGIN_FAILED',
          targetEntityType: 'AUTH',
          targetEntityId: authUser.id,
          targetEmployeeId: null,
          ipAddress,
          userAgent,
          reason: 'Tenant context control-plane unavailable (SYSTEM_ERROR)',
        })

        return {
          success: false,
          message:
            tenantContext.access.userMessage ||
            'Unable to verify workspace status due to a temporary service error. Please retry.',
          session: null,
          employeeProfile: null,
        }
      }

      // 2C. If tenant account, schema, or subscription blocks app entry, preserve session so
      // router can redirect directly to the informative /tenant/* status page while blocking app data
      if (!tenantContext.access.canAccessApplication) {
        await logSecurityEvent({
          actorAuthId: authUser.id,
          actorEmployeeId: null,
          eventType: 'AUTH_LOGIN_SUCCESS',
          targetEntityType: 'AUTH',
          targetEntityId: authUser.id,
          targetEmployeeId: null,
          ipAddress,
          userAgent,
          reason: `Authenticated with workspace status ${tenantContext.access.decisionCode}`,
        })

        return {
          success: true,
          message: tenantContext.access.userMessage,
          session: sessionPayload,
          employeeProfile: null,
          tenantContext: sanitizeTenantContextForClient(tenantContext),
        }
      }

      // 3. Lookup linked Employee profile (UUID authUserId first, unlinked email fallback)
      let employee = await findEmployeeForAuthUser(authUser.id, authUser.email)

      // 3. Enforce account status BEFORE performing any account linking or updates
      if (employee && isBlockedEmployeeStatus(employee.status)) {
        await signOutCurrentRequestSession()

        await logSecurityEvent({
          actorAuthId: authUser.id,
          actorEmployeeId: employee.id,
          eventType: 'AUTH_LOGIN_FAILED',
          targetEntityType: 'AUTH',
          targetEntityId: authUser.id,
          targetEmployeeId: employee.id,
          ipAddress,
          userAgent,
          reason: `Account status is ${employee.status}`,
        })

        return {
          success: false,
          message: `Your account has been ${employee.status.toLowerCase()}. Please contact your system administrator.`,
          session: null,
          employeeProfile: null,
        }
      }

      if (employee && employee.status === 'DRAFT') {
        await signOutCurrentRequestSession()

        await logSecurityEvent({
          actorAuthId: authUser.id,
          actorEmployeeId: employee.id,
          eventType: 'AUTH_LOGIN_FAILED',
          targetEntityType: 'AUTH',
          targetEntityId: authUser.id,
          targetEmployeeId: employee.id,
          ipAddress,
          userAgent,
          reason: 'Account status is DRAFT (not invited or activated)',
        })

        return {
          success: false,
          message:
            'Your account has not been activated yet. Please contact your system administrator.',
          session: null,
          employeeProfile: null,
        }
      }

      // 4. Link unlinked Employee profile after verifying confirmed email
      if (employee && !employee.authUserId) {
        if (!authUser.email_confirmed_at) {
          await signOutCurrentRequestSession()

          await logSecurityEvent({
            actorAuthId: authUser.id,
            actorEmployeeId: employee.id,
            eventType: 'AUTH_LOGIN_FAILED',
            targetEntityType: 'AUTH',
            targetEntityId: authUser.id,
            targetEmployeeId: employee.id,
            ipAddress,
            userAgent,
            reason: 'Email address must be confirmed before linking employee account',
          })

          return {
            success: false,
            message: 'Please verify your email address before signing in.',
            session: null,
            employeeProfile: null,
          }
        }

        employee = await prisma.employee.update({
          where: { id: employee.id },
          data: {
            authUserId: authUser.id,
            parentTenantId: tenantContext.tenantId ?? undefined,
            status: employee.status === 'INVITED' ? 'ACTIVE' : employee.status,
            joinedAt: employee.joinedAt ?? new Date(),
          },
          include: EMPLOYEE_PROFILE_INCLUDE,
        })

        await syncTenantUserEmployeeLink({
          tenantContext,
          authUserId: authUser.id,
          employeeId: employee.id,
          email: employee.email,
        })
      } else if (employee && employee.authUserId === authUser.id && tenantContext.tenantId) {
        await syncTenantUserEmployeeLink({
          tenantContext,
          authUserId: authUser.id,
          employeeId: employee.id,
          email: employee.email,
        })
      }

      // 5. Construct employee profile response from the updated record
      const employeeProfile = employee ? mapEmployeeToAuthProfile(employee) : null

      // 6. Audit log successful sign in
      await logSecurityEvent({
        actorAuthId: authUser.id,
        actorEmployeeId: employee?.id ?? null,
        eventType: 'AUTH_LOGIN_SUCCESS',
        targetEntityType: 'AUTH',
        targetEntityId: authUser.id,
        targetEmployeeId: employee?.id ?? null,
        ipAddress,
        userAgent,
        reason: 'User logged in successfully',
      })

      return {
        success: true,
        message: 'Sign in successful',
        session: sessionPayload,
        employeeProfile,
        tenantContext: sanitizeTenantContextForClient(tenantContext),
      }
    } catch (err: unknown) {
      await signOutCurrentRequestSession()
      console.error(
        '[loginServerFn] Database or auth service error:',
        formatSanitizedDatabaseError(err),
      )

      return {
        success: false,
        message:
          'Unable to complete sign in due to a service connection error. Please try again or contact your administrator.',
        session: null,
        employeeProfile: null,
      }
    }
  })

/**
 * Server function: Sign out user & terminate session
 */
export const logoutServerFn = createServerFn({ method: 'POST' }).handler(
  async () => {
    const { ipAddress, userAgent } = extractRequestAuditContext()

    try {
      const user = await resolveAuthenticatedUser()
      let employeeId: bigint | null = null

      if (user) {
        try {
          const tenantContext = await resolveTenantContext({
            authUserId: user.id,
            email: user.email,
            emailConfirmed: Boolean(user.email_confirmed_at),
          })
          bindTenantContextToCurrentRequest(tenantContext)
          if (tenantContext.access.canAccessApplication && tenantContext.schemaName) {
            const employee = await findEmployeeForAuthUser(user.id, user.email)
            employeeId = employee?.id ?? null
          }
        } catch {
          // Best-effort actor lookup during logout
        }
      }

      await signOutCurrentRequestSession()
      clearRequestMemoizedTenantContext()

      await logSecurityEvent({
        actorAuthId: user?.id ?? null,
        actorEmployeeId: employeeId,
        eventType: 'AUTH_LOGOUT',
        targetEntityType: 'AUTH',
        targetEntityId: user?.id ?? 'ANONYMOUS',
        targetEmployeeId: employeeId,
        ipAddress,
        userAgent,
        reason: 'User initiated sign out',
      })
    } catch (err: unknown) {
      await signOutCurrentRequestSession()
      console.warn(
        '[logoutServerFn] Warning during sign out:',
        formatSanitizedDatabaseError(err),
      )
    }

    return {
      success: true,
      message: 'Signed out successfully',
    }
  },
)

/**
 * Server function: Send password recovery email (Safe generic response)
 */
export const forgotPasswordServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => forgotPasswordSchema.parse(data))
  .handler(async ({ data }) => {
    const { ipAddress, userAgent, origin } = extractRequestAuditContext()

    const rateDecision = await enforceAuthRateLimit({
      action: 'forgot_password',
      ipAddress,
      identifier: data.email,
      userAgent,
    })
    if (!rateDecision.allowed) {
      return {
        success: false,
        rateLimited: true,
        retryAfterSeconds: rateDecision.retryAfterSeconds,
        message: `Too many password recovery requests. Please wait ${rateDecision.retryAfterSeconds} seconds before trying again.`,
      }
    }

    const supabase = createServerSupabaseClient()
    const configuredAppUrl = process.env.APP_URL?.trim().replace(/\/+$/, '')
    if (process.env.NODE_ENV === 'production' && !configuredAppUrl) {
      console.error('[forgotPasswordServerFn] APP_URL is required in production for password reset redirects')
      throw new Error('Password recovery is temporarily unavailable due to server configuration')
    }
    const redirectBase = configuredAppUrl || origin || 'http://localhost:3055'

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(data.email, {
        redirectTo: `${redirectBase}/auth/reset-password`,
      })

      if (error) {
        console.warn(
          '[forgotPasswordServerFn] Suppressed reset error:',
          error.message,
        )
      } else {
        await logSecurityEvent({
          eventType: 'AUTH_PASSWORD_RESET_REQUESTED',
          targetEntityType: 'AUTH',
          targetEntityId: data.email,
          ipAddress,
          userAgent,
          reason: 'Password reset link sent',
        })
      }
    } catch (err: unknown) {
      // Safe generic failure — do not expose email existence
      console.warn(
        '[forgotPasswordServerFn] Suppressed exception:',
        formatSanitizedDatabaseError(err),
      )
    }

    return {
      success: true,
      message:
        'If an account exists with this email, a password reset link has been dispatched.',
    }
  })

/**
 * Server function: Update user password via recovery session
 */
export const resetPasswordServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => resetPasswordSchema.parse(data))
  .handler(async ({ data }) => {
    const { ipAddress, userAgent } = extractRequestAuditContext()

    const rateDecision = await enforceAuthRateLimit({
      action: 'reset_password',
      ipAddress,
      userAgent,
    })
    if (!rateDecision.allowed) {
      return {
        success: false,
        rateLimited: true,
        retryAfterSeconds: rateDecision.retryAfterSeconds,
        message: `Too many password reset attempts. Please wait ${rateDecision.retryAfterSeconds} seconds before trying again.`,
      }
    }

    try {
      const user = await resolveAuthenticatedUser()
      if (!user) {
        return {
          success: false,
          message:
            'Your password reset session has expired. Please request a new reset link.',
        }
      }

      const tenantContext = await resolveTenantContext({
        authUserId: user.id,
        email: user.email,
        emailConfirmed: Boolean(user.email_confirmed_at),
        bypassCache: true,
      })
      bindTenantContextToCurrentRequest(tenantContext)

      if (
        tenantContext.userType !== 'system_admin' &&
        (!tenantContext.access.canAccessApplication || !tenantContext.schemaName)
      ) {
        return {
          success: false,
          message:
            tenantContext.access.userMessage ||
            'An active tenant workspace and subscription are required to reset your password.',
          decisionCode: tenantContext.access.decisionCode,
          redirectPath: tenantContext.access.redirectPath,
        }
      }

      const supabase = createServerSupabaseClient()
      let { error } = await supabase.auth.updateUser({
        password: data.newPassword,
      })

      // Cookie-only recovery sessions lack an Authorization Bearer header for createServerSupabaseClient;
      // fall back to Supabase Admin update for the already-authenticated user.
      if (error && /session missing/i.test(error.message)) {
        const admin = getSupabaseAdmin()
        const adminResult = await admin.auth.admin.updateUserById(user.id, {
          password: data.newPassword,
        })
        error = adminResult.error
      }

      if (error) {
        console.warn(
          '[resetPasswordServerFn] Password update rejected:',
          error.message,
        )
        return {
          success: false,
          message:
            'Unable to update password. Please request a new reset link and ensure your password meets all requirements.',
        }
      }

      let employee = null
      if (tenantContext.access.canAccessApplication && tenantContext.schemaName) {
        employee = await findEmployeeForAuthUser(user.id, user.email)
        if (employee && !isLoginDisallowedEmployeeStatus(employee.status)) {
          await prisma.employee.update({
            where: { id: employee.id },
            data: {
              authUserId: employee.authUserId ?? user.id,
              parentTenantId: tenantContext.tenantId ?? undefined,
              isPasswordChanged: true,
              status: employee.status === 'INVITED' ? 'ACTIVE' : employee.status,
              joinedAt: employee.joinedAt ?? new Date(),
            },
          })
          await syncTenantUserEmployeeLink({
            tenantContext,
            authUserId: user.id,
            employeeId: employee.id,
            email: employee.email,
          })
        }
      }

      await logSecurityEvent({
        actorAuthId: user.id,
        actorEmployeeId: employee?.id ?? null,
        eventType: 'AUTH_PASSWORD_RESET_COMPLETED',
        targetEntityType: 'AUTH',
        targetEntityId: user.id,
        targetEmployeeId: employee?.id ?? null,
        ipAddress,
        userAgent,
        reason: 'Password reset completed successfully',
      })

      return {
        success: true,
        message: 'Your password has been updated successfully. You can now log in.',
      }
    } catch (err: unknown) {
      console.error(
        '[resetPasswordServerFn] Unexpected error:',
        formatSanitizedDatabaseError(err),
      )
      return {
        success: false,
        message: 'Unable to update password due to a server error. Please try again.',
      }
    }
  })

/**
 * Server function: Get current session user and linked employee
 * Reads Authorization: Bearer header or SSR cookies (never query-string tokens).
 */
export const getCurrentSessionServerFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<CurrentSessionResponse> => {
    const { ipAddress, userAgent } = extractRequestAuditContext()
    const user = await resolveAuthenticatedUser()

    if (!user) {
      return {
        user: null,
        employee: null,
        tenantContext: null,
        isAuthenticated: false,
        errorCode: 'UNAUTHENTICATED',
      }
    }

    try {
      const tenantContext = await resolveTenantContext({
        authUserId: user.id,
        email: user.email,
        emailConfirmed: Boolean(user.email_confirmed_at),
      })

      if (tenantContext.userType === 'system_admin' && !tenantContext.supportSession) {
        return {
          user: {
            id: user.id,
            email: user.email || '',
            emailConfirmedAt: user.email_confirmed_at || null,
          },
          employee: null,
          tenantContext: sanitizeTenantContextForClient(tenantContext),
          isAuthenticated: true,
        }
      }

      if (!tenantContext.access.canAccessApplication) {
        return {
          user: {
            id: user.id,
            email: user.email || '',
            emailConfirmedAt: user.email_confirmed_at || null,
          },
          employee: null,
          tenantContext: sanitizeTenantContextForClient(tenantContext),
          isAuthenticated: true,
        }
      }

      bindTenantContextToCurrentRequest(tenantContext)

      const employee = await findEmployeeForAuthUser(user.id, user.email)

      if (employee && isLoginDisallowedEmployeeStatus(employee.status)) {
        await signOutCurrentRequestSession()

        await logSecurityEvent({
          actorAuthId: user.id,
          actorEmployeeId: employee.id,
          eventType: 'AUTH_SESSION_REJECTED',
          targetEntityType: 'AUTH',
          targetEntityId: user.id,
          targetEmployeeId: employee.id,
          ipAddress,
          userAgent,
          reason: `Session rejected because employee status is ${employee.status}`,
        })

        return {
          user: null,
          employee: null,
          tenantContext: null,
          isAuthenticated: false,
          errorCode: 'ACCOUNT_DISABLED',
          message: `Your account is ${employee.status.toLowerCase()}. Please contact your administrator.`,
        }
      }

      return {
        user: {
          id: user.id,
          email: user.email || '',
          emailConfirmedAt: user.email_confirmed_at || null,
        },
        employee: employee ? mapEmployeeToAuthProfile(employee) : null,
        tenantContext: sanitizeTenantContextForClient(tenantContext),
        isAuthenticated: true,
      }
    } catch (err: unknown) {
      console.error(
        '[getCurrentSessionServerFn] Database error while resolving employee profile:',
        formatSanitizedDatabaseError(err),
      )

      return {
        user: {
          id: user.id,
          email: user.email || '',
          emailConfirmedAt: user.email_confirmed_at || null,
        },
        employee: null,
        isAuthenticated: false,
        errorCode: 'DATABASE_UNAVAILABLE',
        message:
          'Unable to verify employee session due to a temporary database connection issue.',
      }
    }
  },
)

/**
 * Server function: Complete first-login password change and mark flag
 */
export const completeFirstLoginPasswordChangeServerFn = createServerFn({
  method: 'POST',
})
  .validator((data: unknown) => completeFirstLoginPasswordSchema.parse(data))
  .handler(async ({ data }) => {
    const { ipAddress, userAgent } = extractRequestAuditContext()
    const user = await resolveAuthenticatedUser(data.accessToken)

    if (!user) {
      return { success: false, message: 'Unauthorized session' }
    }

    const rateDecision = await enforceAuthRateLimit({
      action: 'first_login_password',
      ipAddress,
      identifier: user.id,
      userAgent,
    })
    if (!rateDecision.allowed) {
      return {
        success: false,
        rateLimited: true,
        retryAfterSeconds: rateDecision.retryAfterSeconds,
        message: `Too many password update attempts. Please wait ${rateDecision.retryAfterSeconds} seconds before trying again.`,
      }
    }

    try {
      // 1. Resolve & validate authoritative TenantContext from bluewave_core (fail closed without active subscription/schema)
      const tenantContext = await resolveTenantContext({
        authUserId: user.id,
        email: user.email,
        emailConfirmed: Boolean(user.email_confirmed_at),
        bypassCache: true,
      })

      if (
        !tenantContext.access.canAccessApplication ||
        !tenantContext.tenantId ||
        !tenantContext.schemaName
      ) {
        return {
          success: false,
          message:
            tenantContext.access.userMessage ||
            'An active tenant workspace and subscription are required to update your password.',
          decisionCode: tenantContext.access.decisionCode,
          redirectPath: tenantContext.access.redirectPath,
        }
      }

      bindTenantContextToCurrentRequest(tenantContext)

      // 2. Lookup and authorize employee inside the validated tenant schema BEFORE mutating credentials
      const employee = await findEmployeeForAuthUser(user.id, user.email)

      if (!employee) {
        return {
          success: false,
          message: 'No employee profile is linked to this account.',
        }
      }

      if (isLoginDisallowedEmployeeStatus(employee.status)) {
        await signOutCurrentRequestSession()
        return {
          success: false,
          message:
            'Your account is not eligible to change password. Please contact your administrator.',
        }
      }

      if (employee.authUserId && employee.authUserId !== user.id) {
        return {
          success: false,
          message: 'Account ownership mismatch. Please contact your administrator.',
        }
      }

      if (
        tenantContext.companyId &&
        employee.primaryBranch?.companyId &&
        employee.primaryBranch.companyId.toString() !== tenantContext.companyId
      ) {
        return {
          success: false,
          message: 'Employee company does not match resolved parent tenant.',
        }
      }

      // 3. Single authoritative password update via Supabase Admin API
      const admin = getSupabaseAdmin()
      const { error: updateError } = await admin.auth.admin.updateUserById(
        user.id,
        {
          password: data.newPassword,
        },
      )

      if (updateError) {
        console.warn(
          '[completeFirstLoginPasswordChangeServerFn] Admin update failed:',
          updateError.message,
        )
        return {
          success: false,
          message:
            'Unable to update password. Please ensure your password meets all requirements and try again.',
        }
      }

      // 4. Persist employee password-changed flag, parentTenantId, and activation status in tenant schema
      await prisma.employee.update({
        where: { id: employee.id },
        data: {
          authUserId: employee.authUserId ?? user.id,
          parentTenantId: tenantContext.tenantId,
          isPasswordChanged: true,
          status: employee.status === 'INVITED' ? 'ACTIVE' : employee.status,
          joinedAt: employee.joinedAt ?? new Date(),
        },
      })

      await syncTenantUserEmployeeLink({
        tenantContext,
        authUserId: user.id,
        employeeId: employee.id,
        email: employee.email,
      })

      await logSecurityEvent({
        actorAuthId: user.id,
        actorEmployeeId: employee.id,
        eventType: 'PASSWORD_INITIAL_CHANGE_COMPLETED',
        targetEntityType: 'EMPLOYEE',
        targetEntityId: employee.id.toString(),
        targetEmployeeId: employee.id,
        ipAddress,
        userAgent,
        reason: 'Employee changed default temporary password upon first login',
      })

      return {
        success: true,
        message: 'Password updated successfully.',
        tenantContext: sanitizeTenantContextForClient(tenantContext),
      }
    } catch (err: unknown) {
      console.error(
        '[completeFirstLoginPasswordChangeServerFn] Error:',
        formatSanitizedDatabaseError(err),
      )
      return {
        success: false,
        message:
          'Unable to complete password update due to a server error. Please try again.',
      }
    }
  })
