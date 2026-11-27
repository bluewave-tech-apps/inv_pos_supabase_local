/**
 * Authentication Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/auth/api/auth.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  registerSchema,
} from '../schemas/auth.schema'
import { prisma } from '@/lib/db/prisma'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import { logSecurityEvent } from '@/modules/rbac/services/audit.server'
import { buildEmployeeLookupWhere } from '../utils/employee-lookup'
import type { AuthSessionResponse, AuthEmployeeProfile } from '../types/auth.types'

/**
 * Server function: Authenticate user with Supabase Auth & link Employee profile
 */
export const loginServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => loginSchema.parse(data))
  .handler(async ({ data }): Promise<AuthSessionResponse> => {
    const supabase = createServerSupabaseClient()

    // 1. Authenticate with Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    })

    if (authError || !authData.user) {
      await logSecurityEvent({
        eventType: 'AUTH_LOGIN_FAILED',
        targetEntityType: 'AUTH',
        targetEntityId: data.email,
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

    try {
      // 2. Lookup linked Employee profile
      const employee = await prisma.employee.findFirst({
        where: buildEmployeeLookupWhere(authUser.id, authUser.email),
        include: {
          department: { select: { id: true, name: true } },
          primaryBranch: { select: { id: true, name: true } },
        },
      })

      // If employee exists by email but isn't linked to this authUserId yet, link them!
      if (employee && !employee.authUserId) {
        await prisma.employee.update({
          where: { id: employee.id },
          data: {
            authUserId: authUser.id,
            status: employee.status === 'INVITED' || employee.status === 'DRAFT' ? 'ACTIVE' : employee.status,
            joinedAt: new Date(),
          },
        })
      }

      // 3. Status checks
      if (employee) {
        if (employee.status === 'DEACTIVATED' || employee.status === 'SUSPENDED' || employee.status === 'BLOCKED') {
          await logSecurityEvent({
            actorAuthId: authUser.id,
            actorEmployeeId: employee.id,
            eventType: 'AUTH_LOGIN_FAILED',
            targetEntityType: 'AUTH',
            targetEntityId: authUser.id,
            reason: `Account status is ${employee.status}`,
          })

          return {
            success: false,
            message: `Your account has been ${employee.status.toLowerCase()}. Please contact your system administrator.`,
            session: null,
            employeeProfile: null,
          }
        }
      }

      // 4. Construct employee profile response
      let employeeProfile: AuthEmployeeProfile | null = null
      if (employee) {
        employeeProfile = {
          id: employee.id.toString(),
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
          status: employee.status as any,
          isPasswordChanged: employee.isPasswordChanged ?? false,
        }
      }

      // 5. Audit log successful sign in
      await logSecurityEvent({
        actorAuthId: authUser.id,
        actorEmployeeId: employee?.id || null,
        eventType: 'AUTH_LOGIN_SUCCESS',
        targetEntityType: 'AUTH',
        targetEntityId: authUser.id,
        reason: 'User logged in successfully',
      })

      return {
        success: true,
        message: 'Sign in successful',
        session: authData.session
          ? {
              accessToken: authData.session.access_token,
              refreshToken: authData.session.refresh_token,
              expiresAt: authData.session.expires_at || Math.floor(Date.now() / 1000) + 3600,
              user: {
                id: authUser.id,
                email: authUser.email || '',
                emailConfirmedAt: authUser.email_confirmed_at || null,
              },
            }
          : null,
        employeeProfile,
      }
    } catch (err: unknown) {
      console.error('[loginServerFn] Database error while resolving employee profile:', err)
      return {
        success: false,
        message:
          'Unable to complete sign in due to a database connection error. Please try again or contact your administrator.',
        session: null,
        employeeProfile: null,
      }
    }
  })

/**
 * Server function: Sign out user & terminate session
 */
export const logoutServerFn = createServerFn({ method: 'POST' })
  .handler(async () => {
    const supabase = createServerSupabaseClient()
    await supabase.auth.signOut()

    await logSecurityEvent({
      eventType: 'AUTH_LOGOUT',
      targetEntityType: 'AUTH',
      targetEntityId: 'CURRENT_USER',
      reason: 'User initiated sign out',
    })

    return {
      success: true,
      message: 'Signed out successfully',
    }
  })

/**
 * Server function: Send password recovery email (Safe generic response)
 */
export const forgotPasswordServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => forgotPasswordSchema.parse(data))
  .handler(async ({ data }) => {
    const supabase = createServerSupabaseClient()

    try {
      await supabase.auth.resetPasswordForEmail(data.email, {
        redirectTo: `${process.env.APP_URL || 'http://localhost:3000'}/auth/reset-password`,
      })

      await logSecurityEvent({
        eventType: 'AUTH_PASSWORD_RESET_REQUESTED',
        targetEntityType: 'AUTH',
        targetEntityId: data.email,
        reason: 'Password reset link sent',
      })
    } catch (err) {
      // Safe generic failure — do not expose email existence
      console.warn('[ForgotPassword] Suppressed error to prevent user enumeration:', err)
    }

    return {
      success: true,
      message: 'If an account exists with this email, a password reset link has been dispatched.',
    }
  })

/**
 * Server function: Update user password via recovery session
 */
export const resetPasswordServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => resetPasswordSchema.parse(data))
  .handler(async ({ data }) => {
    const supabase = createServerSupabaseClient()

    const { error } = await supabase.auth.updateUser({
      password: data.newPassword,
    })

    if (error) {
      return {
        success: false,
        message: error.message,
      }
    }

    await logSecurityEvent({
      eventType: 'AUTH_PASSWORD_RESET_COMPLETED',
      targetEntityType: 'AUTH',
      targetEntityId: 'CURRENT_USER',
      reason: 'Password reset completed successfully',
    })

    return {
      success: true,
      message: 'Your password has been updated successfully. You can now log in.',
    }
  })

/**
 * Server function: Restricted public registration (Quarantined with 0 privileges)
 */
export const registerServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => registerSchema.parse(data))
  .handler(async ({ data }) => {
    const supabase = createServerSupabaseClient()

    const { data: authData, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: {
          full_name: data.fullName,
        },
      },
    })

    if (error) {
      return {
        success: false,
        message: error.message,
      }
    }

    await logSecurityEvent({
      actorAuthId: authData.user?.id || null,
      eventType: 'AUTH_REGISTRATION_QUARANTINED',
      targetEntityType: 'AUTH',
      targetEntityId: data.email,
      reason: 'User registered via public form; placed in quarantined zero-permission state pending employee linking',
    })

    return {
      success: true,
      message:
        'Account created successfully. Because this is an enterprise application, your account has zero operational access until an administrator approves and assigns your employee profile.',
    }
  })

/**
 * Server function: Get current session user and linked employee
 */
export const getCurrentSessionServerFn = createServerFn({ method: 'GET' })
  .validator((data?: unknown) =>
    z.object({ accessToken: z.string().optional() }).optional().parse(data)
  )
  .handler(async ({ data }) => {
    let user: any = null

    // 1. Attempt verification via passed accessToken if provided
    if (data?.accessToken) {
      const tokenClient = createServerSupabaseClient(data.accessToken)
      const { data: tokenUserData, error: tokenError } = await tokenClient.auth.getUser(data.accessToken)
      if (!tokenError && tokenUserData?.user) {
        user = tokenUserData.user
      }
    }

    // 2. Attempt verification via cookies / request context
    if (!user) {
      const cookieClient = createServerSupabaseClient()
      const { data: cookieUserData, error: cookieError } = await cookieClient.auth.getUser()
      if (!cookieError && cookieUserData?.user) {
        user = cookieUserData.user
      }
    }

    if (!user) {
      return {
        user: null,
        employee: null,
        isAuthenticated: false,
      }
    }

    const employee = await prisma.employee.findFirst({
      where: buildEmployeeLookupWhere(user.id, user.email),
      include: {
        department: { select: { id: true, name: true } },
        primaryBranch: { select: { id: true, name: true } },
      },
    })

    return {
      user: {
        id: user.id,
        email: user.email || '',
        emailConfirmedAt: user.email_confirmed_at || null,
      },
      employee: employee
        ? {
            id: employee.id.toString(),
            employeeNumber: employee.employeeNumber,
            firstName: employee.firstName,
            lastName: employee.lastName,
            fullName: `${employee.firstName} ${employee.lastName}`,
            email: employee.email,
            jobTitle: employee.jobTitle,
            departmentId: employee.departmentId?.toString() || null,
            departmentName: employee.department?.name || null,
            primaryBranchId: employee.primaryBranchId.toString(),
            primaryBranchName: employee.primaryBranch?.name || null,
            status: employee.status as any,
            isPasswordChanged: employee.isPasswordChanged ?? false,
          }
        : null,
      isAuthenticated: true,
    }
  })

/**
 * Server function: Complete first-login password change and mark flag
 */
export const completeFirstLoginPasswordChangeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        newPassword: z
          .string()
          .min(8, 'Password must be at least 8 characters')
          .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
          .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
          .regex(/[0-9]/, 'Password must contain at least one number')
          .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special symbol'),
        accessToken: z.string().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    let user: any = null

    // 1. Attempt verification via passed accessToken if provided
    if (data.accessToken) {
      const tokenClient = createServerSupabaseClient(data.accessToken)
      const { data: tokenUserData, error: tokenError } = await tokenClient.auth.getUser(data.accessToken)
      if (!tokenError && tokenUserData?.user) {
        user = tokenUserData.user
      }
    }

    // 2. Attempt verification via cookies / request context
    if (!user) {
      const cookieClient = createServerSupabaseClient()
      const { data: cookieUserData, error: cookieError } = await cookieClient.auth.getUser()
      if (!cookieError && cookieUserData?.user) {
        user = cookieUserData.user
      }
    }

    if (!user) {
      return { success: false, message: 'Unauthorized session' }
    }

    try {
      const admin = getSupabaseAdmin()
      const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
        password: data.newPassword,
      })

      if (updateError) {
        return { success: false, message: updateError.message }
      }

      const employee = await prisma.employee.findFirst({
        where: buildEmployeeLookupWhere(user.id, user.email),
      })

      if (employee) {
        await prisma.employee.update({
          where: { id: employee.id },
          data: {
            authUserId: user.id,
            isPasswordChanged: true,
            status: employee.status === 'INVITED' ? 'ACTIVE' : employee.status,
            joinedAt: employee.joinedAt || new Date(),
          },
        })

        await logSecurityEvent({
          actorAuthId: user.id,
          actorEmployeeId: employee.id,
          eventType: 'PASSWORD_INITIAL_CHANGE_COMPLETED',
          targetEntityType: 'EMPLOYEE',
          targetEntityId: employee.id.toString(),
          targetEmployeeId: employee.id,
          reason: 'Employee changed default temporary password upon first login',
        })
      }

      return {
        success: true,
        message: 'Password updated successfully.',
      }
    } catch (err: any) {
      console.error('[completeFirstLoginPasswordChangeServerFn] Error:', err)
      return {
        success: false,
        message: err.message || 'Failed to update password',
      }
    }
  })

