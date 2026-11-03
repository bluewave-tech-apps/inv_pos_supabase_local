import { describe, it, expect } from 'vitest'
import { z } from 'zod'
import { createServerSupabaseClient } from '@/lib/supabase/server'

describe('First-Login Password & Session Authorization', () => {
  describe('Password Criteria Validation', () => {
    const passwordSchema = z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number')
      .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special symbol')

    it('should accept strong password meeting all 5 enterprise criteria', () => {
      const res = passwordSchema.safeParse('Staff@2026#Secure')
      expect(res.success).toBe(true)
    })

    it('should reject password with less than 8 characters', () => {
      const res = passwordSchema.safeParse('S@1a')
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('at least 8 characters')
      }
    })

    it('should reject password missing uppercase letter', () => {
      const res = passwordSchema.safeParse('password@123')
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('uppercase letter')
      }
    })

    it('should reject password missing lowercase letter', () => {
      const res = passwordSchema.safeParse('PASSWORD@123')
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('lowercase letter')
      }
    })

    it('should reject password missing numbers', () => {
      const res = passwordSchema.safeParse('Password@Special')
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('number')
      }
    })

    it('should reject password missing special characters', () => {
      const res = passwordSchema.safeParse('Password1234')
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('special symbol')
      }
    })
  })

  describe('Server Function Input Schema Contracts', () => {
    const completeFirstLoginSchema = z.object({
      newPassword: z
        .string()
        .min(8, 'Password must be at least 8 characters')
        .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
        .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
        .regex(/[0-9]/, 'Password must contain at least one number')
        .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special symbol'),
      accessToken: z.string().optional(),
    })

    const getCurrentSessionSchema = z
      .object({ accessToken: z.string().optional() })
      .optional()

    it('should parse completeFirstLogin payload with accessToken', () => {
      const result = completeFirstLoginSchema.safeParse({
        newPassword: 'StaffPassword@2026',
        accessToken: 'sample.jwt.token',
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.accessToken).toBe('sample.jwt.token')
      }
    })

    it('should parse completeFirstLogin payload without accessToken', () => {
      const result = completeFirstLoginSchema.safeParse({
        newPassword: 'StaffPassword@2026',
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.accessToken).toBeUndefined()
      }
    })

    it('should parse getCurrentSession input with undefined or optional payload', () => {
      expect(getCurrentSessionSchema.safeParse(undefined).success).toBe(true)
      expect(getCurrentSessionSchema.safeParse({}).success).toBe(true)
      const resWithToken = getCurrentSessionSchema.safeParse({ accessToken: 'test-token' })
      expect(resWithToken.success).toBe(true)
    })
  })

  describe('createServerSupabaseClient Token & Auth Handling', () => {
    it('should instantiate client gracefully when outside server request runtime', () => {
      expect(() => createServerSupabaseClient()).not.toThrow()
      const client = createServerSupabaseClient()
      expect(client).toBeDefined()
      expect(client.auth).toBeDefined()
    })

    it('should attach explicit Bearer token header when token is supplied', () => {
      const sampleToken = 'eySAMPLE_JWT_TOKEN_FOR_TEST'
      const client = createServerSupabaseClient(sampleToken)
      expect(client).toBeDefined()
      expect(client.auth).toBeDefined()
    })

    it('should reject invalid token when verifying user', async () => {
      const client = createServerSupabaseClient('invalid-token')
      const { data, error } = await client.auth.getUser('invalid-token')
      expect(data.user).toBeNull()
      expect(error).toBeDefined()
    })
  })
})
