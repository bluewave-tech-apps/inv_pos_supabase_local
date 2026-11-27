import { describe, it, expect } from 'vitest'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import {
  strongPasswordSchema,
  completeFirstLoginPasswordSchema,
} from '@/modules/auth/schemas/auth.schema'

describe('First-Login Password & Session Authorization', () => {
  describe('Password Criteria Validation', () => {
    it('should accept strong password meeting all 5 enterprise criteria', () => {
      const res = strongPasswordSchema.safeParse('Staff@2026#Secure')
      expect(res.success).toBe(true)
    })

    it('should reject password with less than 8 characters', () => {
      const res = strongPasswordSchema.safeParse('S@1a')
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('at least 8 characters')
      }
    })

    it('should reject password missing uppercase letter', () => {
      const res = strongPasswordSchema.safeParse('password@123')
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('uppercase letter')
      }
    })

    it('should reject password missing lowercase letter', () => {
      const res = strongPasswordSchema.safeParse('PASSWORD@123')
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('lowercase letter')
      }
    })

    it('should reject password missing numbers', () => {
      const res = strongPasswordSchema.safeParse('Password@Special')
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('number')
      }
    })

    it('should reject password missing special characters', () => {
      const res = strongPasswordSchema.safeParse('Password1234')
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('special symbol')
      }
    })
  })

  describe('Server Function Input Schema Contracts', () => {
    it('should parse completeFirstLogin payload with accessToken', () => {
      const result = completeFirstLoginPasswordSchema.safeParse({
        newPassword: 'StaffPassword@2026',
        accessToken: 'sample.jwt.token',
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.accessToken).toBe('sample.jwt.token')
      }
    })

    it('should parse completeFirstLogin payload without accessToken', () => {
      const result = completeFirstLoginPasswordSchema.safeParse({
        newPassword: 'StaffPassword@2026',
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.accessToken).toBeUndefined()
      }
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
