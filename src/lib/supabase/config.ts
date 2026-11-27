/**
 * Supabase Environment Configuration
 * Validates required environment variables for Supabase Auth and Admin operations.
 * @module lib/supabase/config
 */

import { z } from 'zod'

// ---------------------------------------------------------------------------
// Schema – validates at runtime on first import
// ---------------------------------------------------------------------------

const supabaseEnvSchema = z.object({
  /** Public Supabase project URL */
  VITE_SUPABASE_URL: z
    .string()
    .url('VITE_SUPABASE_URL must be a valid URL')
    .min(1, 'VITE_SUPABASE_URL is required'),

  /** Public anon/publishable key (safe for client-side) */
  VITE_SUPABASE_KEY: z
    .string()
    .min(20, 'VITE_SUPABASE_KEY must be at least 20 characters'),

  /** Service role key – server-side ONLY, never expose to the client */
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .min(20, 'SUPABASE_SERVICE_ROLE_KEY must be at least 20 characters')
    .optional(),
})

export type SupabaseEnv = z.infer<typeof supabaseEnvSchema>

// ---------------------------------------------------------------------------
// Runtime helpers
// ---------------------------------------------------------------------------

/**
 * Returns validated Supabase environment variables.
 * Throws a descriptive `ZodError` when required variables are missing or invalid.
 */
function getEnv(): SupabaseEnv {
  const metaEnv =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      : undefined

  const raw = {
    VITE_SUPABASE_URL:
      metaEnv?.VITE_SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      process.env.SUPABASE_URL,
    VITE_SUPABASE_KEY: metaEnv?.VITE_SUPABASE_KEY || process.env.VITE_SUPABASE_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  }

  return supabaseEnvSchema.parse(raw)
}

// ---------------------------------------------------------------------------
// Exported singleton – parsed once, cached forever
// ---------------------------------------------------------------------------

let _cached: SupabaseEnv | null = null

export function getSupabaseConfig(): SupabaseEnv {
  if (!_cached) {
    _cached = getEnv()
  }
  return _cached
}

// Convenience re-exports for common access patterns
export const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'http://localhost:8001'
export const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_KEY || ''
export const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
