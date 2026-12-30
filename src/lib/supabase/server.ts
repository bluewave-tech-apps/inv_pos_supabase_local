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
import { getRequest, appendResponseHeader } from '@tanstack/react-start/server'
import { getSupabaseUrl, getSupabaseAnonKey } from './config'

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
 * sessions through HTTP cookies with an explicit context.
 */
export function createSSRClient(context: ServerContext): SupabaseClient {
  const { request, responseHeaders } = context
  const headers = responseHeaders ?? new Headers()

  return createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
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
 * Server client for direct server functions and SSR operations.
 * Automatically synchronizes with TanStack Start request cookies and Bearer tokens,
 * with optional explicit token override.
 */
export function createServerSupabaseClient(token?: string): SupabaseClient {
  // 1. Explicit token provided
  if (token) {
    return createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    })
  }

  // 2. Resolve request context from TanStack Start server runtime
  let request: Request | null = null
  try {
    request = getRequest()
  } catch {
    // Outside server request runtime (e.g. testing or CLI bootstrap)
  }

  if (request) {
    // Check Authorization header for Bearer token
    const authHeader = request.headers.get('Authorization')
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const bearerToken = authHeader.substring(7).trim()
      if (bearerToken) {
        return createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
          global: {
            headers: {
              Authorization: `Bearer ${bearerToken}`,
            },
          },
        })
      }
    }

    // Use SSR cookie client if inside server request
    return createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      cookies: {
        getAll() {
          const cookieHeader = request?.headers.get('Cookie') ?? ''
          return parseCookieHeader(cookieHeader)
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: any }>) {
          cookiesToSet.forEach(({ name, value, options }) => {
            try {
              appendResponseHeader(
                'Set-Cookie',
                serializeCookieHeader(name, value, options),
              )
            } catch {
              // Ignore if headers are already sent or immutable
            }
          })
        },
      },
    })
  }

  // 3. Fallback anon client for standalone scripts/tests
  return createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })
}

/**
 * Cookie-backed Supabase client for server requests.
 * Always uses HTTP cookies (even when an Authorization Bearer header is present)
 * so server-side signOut reliably clears SSR auth cookies.
 */
export function createCookieSupabaseClient(): SupabaseClient | null {
  let request: Request | null = null
  try {
    request = getRequest()
  } catch {
    return null
  }

  if (!request) {
    return null
  }

  return createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        const cookieHeader = request?.headers.get('Cookie') ?? ''
        return parseCookieHeader(cookieHeader)
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: any }>) {
        cookiesToSet.forEach(({ name, value, options }) => {
          try {
            appendResponseHeader(
              'Set-Cookie',
              serializeCookieHeader(name, value, options),
            )
          } catch {
            // Ignore if headers are already sent or immutable
          }
        })
      },
    },
  })
}
