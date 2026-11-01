/**
 * Supabase SSR Server Client
 *
 * Creates a Supabase client for server-side rendering that properly handles
 * cookie-based session management via @supabase/ssr.
 *
 * @module lib/supabase/server
 */

import { createServerClient, parseCookieHeader, serializeCookieHeader } from '@supabase/ssr'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ServerContext {
  request: Request
  responseHeaders?: Headers
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/**
 * Creates a Supabase client for server-side operations that manages auth
 * sessions through HTTP cookies.
 */
export function createSSRClient(context: ServerContext): SupabaseClient {
  const { request, responseHeaders } = context
  const headers = responseHeaders ?? new Headers()

  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        const cookieHeader = request.headers.get('Cookie') ?? ''
        return parseCookieHeader(cookieHeader)
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: any }>) {
        cookiesToSet.forEach(({ name, value, options }) => {
          headers.append(
            'Set-Cookie',
            serializeCookieHeader(name, value, options),
          )
        })
      },
    },
  })
}

/**
 * Server client for direct server-side operations.
 */
export function createServerSupabaseClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })
}
