/**
 * Contract: Supabase Auth & Session Management API
 * Feature: 003-auth-rbac-system
 */

export interface LoginRequest {
  email: string
  password: string
  rememberMe?: boolean
}

export interface AuthSessionResponse {
  success: boolean
  message?: string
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
  employeeProfile: {
    id: string
    employeeNumber: string
    firstName: string
    lastName: string
    fullName: string
    email: string
    jobTitle: string | null
    departmentId: string | null
    primaryBranchId: string
    status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED' | 'DRAFT' | 'INVITED'
  } | null
}

export interface ForgotPasswordRequest {
  email: string
}

export interface ResetPasswordRequest {
  newPassword: string
  confirmPassword: string
}

export interface InviteEmployeeRequest {
  firstName: string
  lastName: string
  email: string
  employeeNumber?: string
  phone?: string
  jobTitle?: string
  departmentId?: string
  primaryBranchId: string
  initialRoles?: Array<{
    roleId: string
    scopeType: 'COMPANY' | 'BRANCH' | 'WAREHOUSE'
    targetIds?: string[]
    effectiveFrom?: string
    effectiveTo?: string
  }>
}

export interface AcceptInvitationRequest {
  token: string
  password: string
  confirmPassword: string
}

export interface SignOutResponse {
  success: boolean
}

