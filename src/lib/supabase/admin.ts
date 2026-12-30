/**
 * Supabase Admin Client — Server-side ONLY
 *
 * Uses the SUPABASE_SERVICE_ROLE_KEY to bypass RLS for administrative operations
 * such as creating Auth users, sending invitations, and managing employee records.
 *
 * ⚠️  NEVER import this file in client-side code or components.
 *     The bundler must tree-shake it away from client bundles.
 *
 * @module lib/supabase/admin
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseUrl, getSupabaseServiceRoleKey } from './config.ts'

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/**
 * Typed configuration error so sanitized server-function logs surface
 * `SUPABASE_ADMIN_NOT_CONFIGURED` without leaking environment secrets.
 */
export class SupabaseAdminConfigError extends Error {
  readonly code = 'SUPABASE_ADMIN_NOT_CONFIGURED' as const

  constructor(message: string) {
    super(message)
    this.name = 'SupabaseAdminConfigError'
  }
}

// ---------------------------------------------------------------------------
// Singleton (fingerprinted by URL + service role key for live env reload)
// ---------------------------------------------------------------------------

interface CachedAdminClient {
  client: SupabaseClient
  url: string
  serviceRoleKey: string
}

let _cachedAdmin: CachedAdminClient | null = null

/**
 * Clears the cached admin client singleton. Intended for test isolation.
 */
export function resetSupabaseAdminForTests(): void {
  _cachedAdmin = null
}

/**
 * Returns a Supabase client authenticated with the service role key.
 * This client bypasses Row-Level Security — use only in trusted server contexts.
 * Reads env dynamically and rebuilds the singleton if URL or key changes.
 *
 * @throws {SupabaseAdminConfigError} If SUPABASE_SERVICE_ROLE_KEY is not set.
 */
export function getSupabaseAdmin(): SupabaseClient {
  const url = getSupabaseUrl()
  const serviceRoleKey = getSupabaseServiceRoleKey()

  if (!serviceRoleKey) {
    _cachedAdmin = null
    const legacyHint = process.env.VITE_SUPABASE_SECRET_KEY?.trim()
      ? ' Detected legacy VITE_SUPABASE_SECRET_KEY in environment — rename it to SUPABASE_SERVICE_ROLE_KEY (never use VITE_ prefix for service secrets).'
      : ''

    throw new SupabaseAdminConfigError(
      '[SupabaseAdmin] SUPABASE_SERVICE_ROLE_KEY is not configured. ' +
        'Add it to your .env file. This key must NEVER be exposed to clients.' +
        legacyHint,
    )
  }

  if (
    !_cachedAdmin ||
    _cachedAdmin.url !== url ||
    _cachedAdmin.serviceRoleKey !== serviceRoleKey
  ) {
    _cachedAdmin = {
      url,
      serviceRoleKey,
      client: createClient(url, serviceRoleKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }),
    }
  }

  return _cachedAdmin.client
}

export default getSupabaseAdmin

