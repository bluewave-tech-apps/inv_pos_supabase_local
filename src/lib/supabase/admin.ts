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
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from './config.ts'

// ---------------------------------------------------------------------------
// Singleton
// ---------------------------------------------------------------------------

let _adminClient: SupabaseClient | null = null

/**
 * Returns a Supabase client authenticated with the service role key.
 * This client bypasses Row-Level Security — use only in trusted server contexts.
 *
 * @throws {Error} If SUPABASE_SERVICE_ROLE_KEY is not set.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      '[SupabaseAdmin] SUPABASE_SERVICE_ROLE_KEY is not configured. ' +
        'Add it to your .env file. This key must NEVER be exposed to clients.',
    )
  }

  if (!_adminClient) {
    _adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  }

  return _adminClient
}

export default getSupabaseAdmin

