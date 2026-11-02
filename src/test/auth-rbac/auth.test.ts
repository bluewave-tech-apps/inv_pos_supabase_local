import { describe, it, expect } from 'vitest'
import {
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  acceptInvitationSchema,
} from '@/modules/auth/schemas/auth.schema'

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
})

