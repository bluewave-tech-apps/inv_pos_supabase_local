/**
 * Supabase Auth & Session Management Types
 * Feature: 003-auth-rbac-system
 * @module modules/auth/types/auth.types
 */

import type { TenantContext } from '@/modules/tenant-context/types/tenant-context.types'

export interface LoginRequest {
  email: string
  password: string
  rememberMe?: boolean
}

export interface RegisterRequest {
  fullName: string
  email: string
  password: string
  confirmPassword?: string
}

export interface ForgotPasswordRequest {
  email: string
}

export interface ResetPasswordRequest {
  newPassword: string
  confirmPassword: string
}

export interface AcceptInvitationRequest {
  token: string
  password?: string
  confirmPassword?: string
}

export interface AuthEmployeeProfile {
  id: string
  companyId?: string | null
  employeeNumber: string
  firstName: string
  lastName: string
  fullName: string
  email: string
  jobTitle?: string | null
  departmentId?: string | null
  departmentName?: string | null
  primaryBranchId: string
  primaryBranchName?: string | null
  status: 'DRAFT' | 'INVITED' | 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED' | 'BLOCKED'
  isPasswordChanged: boolean
}

export type SessionErrorCode =
  | 'UNAUTHENTICATED'
  | 'ACCOUNT_DISABLED'
  | 'DATABASE_UNAVAILABLE'

export interface CurrentSessionResponse {
  user: {
    id: string
    email: string
    emailConfirmedAt: string | null
  } | null
  employee: AuthEmployeeProfile | null
  tenantContext?: TenantContext | null
  isAuthenticated: boolean
  errorCode?: SessionErrorCode
  message?: string
}

export interface AuthSessionResponse {
  success: boolean
  message?: string
  rateLimited?: boolean
  retryAfterSeconds?: number
  session: {
    accessToken: string
    refreshToken: string
    expiresAt: number
    user: {
      id: string
      email: string
      emailConfirmedAt: string | null
    }
  } | null
  employeeProfile: AuthEmployeeProfile | null
  tenantContext?: TenantContext | null
}

export interface AuthState {
  user: {
    id: string
    email: string
    emailConfirmedAt?: string | null
  } | null
  employeeProfile: AuthEmployeeProfile | null
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null
}
