import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const { mockCreateClient } = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: mockCreateClient,
}))

import {
  getSupabaseAdmin,
  resetSupabaseAdminForTests,
  SupabaseAdminConfigError,
} from '@/lib/supabase/admin'

describe('getSupabaseAdmin & dynamic env configuration', () => {
  const originalEnv: Record<string, string | undefined> = {}
  const trackedKeys = [
    'SUPABASE_SERVICE_ROLE_KEY',
    'VITE_SUPABASE_SECRET_KEY',
    'VITE_SUPABASE_URL',
    'SUPABASE_URL',
  ] as const

  beforeEach(() => {
    vi.clearAllMocks()
    resetSupabaseAdminForTests()
    for (const key of trackedKeys) {
      originalEnv[key] = process.env[key]
    }
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    delete process.env.VITE_SUPABASE_SECRET_KEY
    process.env.VITE_SUPABASE_URL = 'http://localhost:8001'
    delete process.env.SUPABASE_URL

    let clientSeq = 0
    mockCreateClient.mockImplementation((url: string, key: string) => ({
      __seq: ++clientSeq,
      url,
      key,
    }))
  })

  afterEach(() => {
    resetSupabaseAdminForTests()
    for (const key of trackedKeys) {
      if (originalEnv[key] === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = originalEnv[key]
      }
    }
  })

  it('throws SupabaseAdminConfigError with code SUPABASE_ADMIN_NOT_CONFIGURED when SUPABASE_SERVICE_ROLE_KEY is missing', () => {
    let caught: unknown
    try {
      getSupabaseAdmin()
    } catch (err) {
      caught = err
    }

    expect(caught).toBeInstanceOf(SupabaseAdminConfigError)
    expect(caught).toMatchObject({
      name: 'SupabaseAdminConfigError',
      code: 'SUPABASE_ADMIN_NOT_CONFIGURED',
    })
    expect(mockCreateClient).not.toHaveBeenCalled()
  })

  it('includes migration hint without leaking secret value when legacy VITE_SUPABASE_SECRET_KEY is set', () => {
    const dummySecret = 'sb_secret_dummy_test_value_1234567890'
    process.env.VITE_SUPABASE_SECRET_KEY = dummySecret

    let caught: unknown
    try {
      getSupabaseAdmin()
    } catch (err) {
      caught = err
    }

    expect(caught).toBeInstanceOf(SupabaseAdminConfigError)
    const error = caught as SupabaseAdminConfigError
    expect(error.message).toContain('VITE_SUPABASE_SECRET_KEY')
    expect(error.message).toContain('SUPABASE_SERVICE_ROLE_KEY')
    expect(error.message).not.toContain(dummySecret)
    expect(mockCreateClient).not.toHaveBeenCalled()
  })

  it('dynamically picks up SUPABASE_SERVICE_ROLE_KEY after module import and caches singleton for matching config', () => {
    expect(() => getSupabaseAdmin()).toThrow(SupabaseAdminConfigError)

    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_dynamic_loaded_key_12345'
    const first = getSupabaseAdmin()
    const second = getSupabaseAdmin()

    expect(first).toBe(second)
    expect(mockCreateClient).toHaveBeenCalledTimes(1)
    expect(mockCreateClient).toHaveBeenCalledWith(
      'http://localhost:8001',
      'sb_secret_dynamic_loaded_key_12345',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    )
  })

  it('rebuilds the singleton when SUPABASE_SERVICE_ROLE_KEY or VITE_SUPABASE_URL changes', () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_initial_key_1234567890'
    const first = getSupabaseAdmin()

    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_rotated_key_1234567890'
    const afterKeyRotation = getSupabaseAdmin()
    expect(afterKeyRotation).not.toBe(first)

    process.env.VITE_SUPABASE_URL = 'http://localhost:9001'
    const afterUrlChange = getSupabaseAdmin()
    expect(afterUrlChange).not.toBe(afterKeyRotation)
    expect(mockCreateClient).toHaveBeenCalledTimes(3)
  })
})

