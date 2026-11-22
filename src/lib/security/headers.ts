/**
 * Security headers configuration for TanStack Start SSR & API responses
 */
export const defaultSecurityHeaders: Record<string, string> = {
  // Prevent clickjacking
  'X-Frame-Options': 'DENY',
  // Block MIME-type sniffing
  'X-Content-Type-Options': 'nosniff',
  // Referrer control
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Permissions Policy (camera allowed for self to enable in-browser POS barcode scanner)
  'Permissions-Policy':
    'camera=(self), microphone=(), geolocation=(), browsing-topics=()',
  // Content Security Policy (PWA-ready: allows same-origin Service Worker & Web App Manifest)
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https: blob:",
    "font-src 'self' data:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "connect-src 'self' http://localhost:8001 https://*.supabase.co ws://localhost:8001 wss://*.supabase.co",
    "frame-ancestors 'none'",
  ].join('; '),
}

export function applySecurityHeaders(headers: Headers): Headers {
  for (const [key, value] of Object.entries(defaultSecurityHeaders)) {
    if (!headers.has(key)) {
      headers.set(key, value)
    }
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
  } else if (pathname.startsWith('/icons/')) {
    if (!headers.has('Cache-Control')) {
      headers.set('Cache-Control', 'public, max-age=86400')
    }
  }
  return headers
}
