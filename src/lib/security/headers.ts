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
  // Content Security Policy
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https: blob:",
    "font-src 'self' data:",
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
