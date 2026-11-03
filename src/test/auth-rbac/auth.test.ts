import { describe, it, expect, beforeEach } from 'vitest'
import {
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  acceptInvitationSchema,
} from '@/modules/auth/schemas/auth.schema'
import { useAuthStore } from '@/modules/auth/hooks/useAuth'

describe('Auth Validation Schemas', () => {
  describe('loginSchema', () => {
    it('should validate valid email and password', () => {
      const result = loginSchema.safeParse({
        email: 'employee@company.com',
        password: 'Password123!',
        rememberMe: true,
      })
      expect(result.success).toBe(true)
    })

    it('should reject invalid email format', () => {
      const result = loginSchema.safeParse({
        email: 'not-an-email',
        password: 'Password123!',
      })
      expect(result.success).toBe(false)
    })

    it('should reject short passwords (< 6 chars)', () => {
      const result = loginSchema.safeParse({
        email: 'employee@company.com',
        password: '123',
      })
      expect(result.success).toBe(false)
    })
  })

  describe('forgotPasswordSchema', () => {
    it('should validate proper email', () => {
      const result = forgotPasswordSchema.safeParse({
        email: 'user@inventory.local',
      })
      expect(result.success).toBe(true)
    })

    it('should fail with empty or invalid email', () => {
      const result = forgotPasswordSchema.safeParse({
        email: '',
      })
      expect(result.success).toBe(false)
    })
  })

  describe('resetPasswordSchema', () => {
    it('should accept matching complex passwords (8+ chars)', () => {
      const result = resetPasswordSchema.safeParse({
        newPassword: 'StrongPassword123!',
        confirmPassword: 'StrongPassword123!',
      })
      expect(result.success).toBe(true)
    })

    it('should reject mismatched passwords', () => {
      const result = resetPasswordSchema.safeParse({
        newPassword: 'StrongPassword123!',
        confirmPassword: 'DifferentPassword123!',
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0].message).toContain("Passwords don't match")
      }
    })

    it('should reject passwords shorter than 8 characters', () => {
      const result = resetPasswordSchema.safeParse({
        newPassword: 'short',
        confirmPassword: 'short',
      })
      expect(result.success).toBe(false)
    })
  })

  describe('acceptInvitationSchema', () => {
    it('should validate invitation acceptance with password and token', () => {
      const result = acceptInvitationSchema.safeParse({
        token: 'sample-invitation-token',
        password: 'SecurePassword123!',
        confirmPassword: 'SecurePassword123!',
      })
      expect(result.success).toBe(true)
    })

    it('should reject mismatched passwords on invitation accept', () => {
      const result = acceptInvitationSchema.safeParse({
        token: 'sample-invitation-token',
        password: 'SecurePassword123!',
        confirmPassword: 'DifferentPassword123!',
      })
      expect(result.success).toBe(false)
    })
  })

  describe('useAuthStore Persistence & Session', () => {
    beforeEach(() => {
      useAuthStore.getState().clearSession()
    })

    it('should set session and mark authenticated', () => {
      useAuthStore.getState().setSession(
        { id: 'usr-123', email: 'admin@apex.local' },
        {
          id: '1',
          employeeNumber: 'EMP-001',
          firstName: 'System',
          lastName: 'Admin',
          fullName: 'System Admin',
          email: 'admin@apex.local',
          jobTitle: 'Admin',
          departmentId: null,
          departmentName: null,
          primaryBranchId: '1',
          primaryBranchName: 'Cairo HQ',
          status: 'ACTIVE',
          isPasswordChanged: true,
        }
      )

      const state = useAuthStore.getState()
      expect(state.isAuthenticated).toBe(true)
      expect(state.user?.email).toBe('admin@apex.local')
      expect(state.employeeProfile?.employeeNumber).toBe('EMP-001')
    })

    it('should clear session and reset authenticated state to false', () => {
      useAuthStore.getState().setSession(
        { id: 'usr-123', email: 'admin@apex.local' },
        null
      )
      expect(useAuthStore.getState().isAuthenticated).toBe(true)

      useAuthStore.getState().clearSession()
      const state = useAuthStore.getState()
      expect(state.isAuthenticated).toBe(false)
      expect(state.user).toBeNull()
      expect(state.employeeProfile).toBeNull()
    })
  })
})

