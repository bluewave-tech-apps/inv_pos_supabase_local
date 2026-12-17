/**
 * Security headers configuration for TanStack Start SSR & API responses
 */

function addOriginWithWebsocket(
  origins: Set<string>,
  rawUrl: string | undefined,
  isProduction: boolean,
): void {
  if (!rawUrl) return
  const trimmed = rawUrl.trim()
  if (!trimmed) return

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      if (isProduction && parsed.protocol === 'http:') return
      origins.add(parsed.origin)
      const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:'
      origins.add(`${wsProtocol}//${parsed.host}`)
    } else if (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') {
      if (isProduction && parsed.protocol === 'ws:') return
      origins.add(parsed.origin)
    }
  } catch {
    // Allow literal CSP tokens like 'self' or wildcard host patterns if free of whitespace/delimiters
    if (!/[\s;'"]/.test(trimmed)) {
      origins.add(trimmed)
    }
  }
}

export function resolveConnectSrcOrigins(
  env?: Record<string, string | undefined>,
): string[] {
  const usedDefaultEnv = env === undefined
  const activeEnv = env ?? (typeof process !== 'undefined' ? process.env : {})
  const isProduction = activeEnv.NODE_ENV === 'production'
  const origins = new Set<string>([
    "'self'",
    'https://*.supabase.co',
    'wss://*.supabase.co',
    'https://maps.googleapis.com',
    'https://places.googleapis.com',
    'https://maps.gstatic.com',
  ])

  if (!isProduction) {
    origins.add('http://localhost:8001')
    origins.add('ws://localhost:8001')
  }

  addOriginWithWebsocket(origins, activeEnv.VITE_SUPABASE_URL, isProduction)
  addOriginWithWebsocket(origins, activeEnv.SUPABASE_URL, isProduction)

  if (usedDefaultEnv && !activeEnv.VITE_SUPABASE_URL && !activeEnv.SUPABASE_URL) {
    const buildTimeViteSupabaseUrl =
      typeof import.meta !== 'undefined'
        ? (
            import.meta as unknown as {
              env?: Record<string, string | undefined>
            }
          ).env?.VITE_SUPABASE_URL
        : undefined
    addOriginWithWebsocket(origins, buildTimeViteSupabaseUrl, isProduction)
  }

  if (activeEnv.CSP_EXTRA_CONNECT_SRC) {
    for (const token of activeEnv.CSP_EXTRA_CONNECT_SRC.split(/[\s,]+/)) {
      addOriginWithWebsocket(origins, token, isProduction)
    }
  }

  return Array.from(origins)
}

export function buildContentSecurityPolicy(
  env: Record<string, string | undefined> = typeof process !== 'undefined'
    ? process.env
    : {},
): string {
  const connectSrc = resolveConnectSrcOrigins(env).join(' ')
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://maps.gstatic.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: https: blob:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    `connect-src ${connectSrc}`,
    "frame-ancestors 'none'",
  ].join('; ')
}

export const defaultSecurityHeaders: Record<string, string> = {
  // Prevent clickjacking
  'X-Frame-Options': 'DENY',
  // Block MIME-type sniffing
  'X-Content-Type-Options': 'nosniff',
  // Referrer control
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Cross-origin process & resource isolation
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  // Permissions Policy (camera & geolocation allowed for self to enable POS barcode scanner and map picker)
  'Permissions-Policy':
    'camera=(self), microphone=(), geolocation=(self), browsing-topics=()',
  // Content Security Policy (PWA-ready: allows same-origin Service Worker & Web App Manifest)
  'Content-Security-Policy': buildContentSecurityPolicy(),
}

export function applySecurityHeaders(
  headers: Headers,
  opts?: { isHttps?: boolean },
): Headers {
  for (const [key, value] of Object.entries(defaultSecurityHeaders)) {
    if (key === 'Content-Security-Policy') continue
    if (!headers.has(key)) {
      headers.set(key, value)
    }
  }

  if (!headers.has('Content-Security-Policy')) {
    const env = typeof process !== 'undefined' ? process.env : undefined
    headers.set('Content-Security-Policy', buildContentSecurityPolicy(env))
  }

  const isProd =
    typeof process !== 'undefined' && process.env.NODE_ENV === 'production'
  if ((opts?.isHttps || isProd) && !headers.has('Strict-Transport-Security')) {
    headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    )
  }

  return headers
}

/**
 * Applies strict PWA caching and MIME headers based on request pathname:
 * - `/sw.js`: never HTTP-cached so browsers always check for updates cleanly
 * - `/manifest.webmanifest`: explicit manifest MIME type + short cache
 * - `/assets/*`: immutable 1-year cache for content-hashed Vite bundles
 * - `/icons/*`: 24-hour cache
 */
export function applyPwaCacheHeaders(pathname: string, headers: Headers): Headers {
  if (pathname === '/sw.js') {
    headers.set('Cache-Control', 'no-cache, no-store, must-revalidate')
    headers.set('Service-Worker-Allowed', '/')
    headers.set('Content-Type', 'application/javascript; charset=utf-8')
  } else if (pathname === '/manifest.webmanifest') {
    headers.set('Content-Type', 'application/manifest+json; charset=utf-8')
    headers.set('Cache-Control', 'public, max-age=3600')
  } else if (pathname.startsWith('/assets/')) {
    if (!headers.has('Cache-Control')) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable')
    }
  } else if (pathname.startsWith('/icons/') || pathname === '/favicon.ico') {
    if (!headers.has('Cache-Control')) {
      headers.set('Cache-Control', 'public, max-age=86400')
    }
  }
  return headers
}
