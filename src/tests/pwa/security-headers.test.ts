import { describe, expect, it } from 'vitest'
import {
  applyPwaCacheHeaders,
  applySecurityHeaders,
  defaultSecurityHeaders,
} from '@/lib/security/headers'

describe('PWA Security & Cache Headers', () => {
  it('allows same-origin Service Worker and Web App Manifest in CSP', () => {
    const csp = defaultSecurityHeaders['Content-Security-Policy']
    expect(csp).toContain("worker-src 'self'")
    expect(csp).toContain("manifest-src 'self'")
  })

  it('sets no-cache and Service-Worker-Allowed headers for /sw.js', () => {
    const headers = new Headers()
    applySecurityHeaders(headers)
    applyPwaCacheHeaders('/sw.js', headers)

    expect(headers.get('Cache-Control')).toBe('no-cache, no-store, must-revalidate')
    expect(headers.get('Service-Worker-Allowed')).toBe('/')
    expect(headers.get('Content-Type')).toContain('application/javascript')
  })

  it('sets application/manifest+json for /manifest.webmanifest', () => {
    const headers = new Headers()
    applyPwaCacheHeaders('/manifest.webmanifest', headers)

    expect(headers.get('Content-Type')).toContain('application/manifest+json')
    expect(headers.get('Cache-Control')).toBe('public, max-age=3600')
  })

  it('allows Google Maps & Places origins in CSP and enables geolocation for self', () => {
    const csp = defaultSecurityHeaders['Content-Security-Policy']
    expect(csp).toContain('https://maps.googleapis.com')
    expect(csp).toContain('https://places.googleapis.com')
    expect(csp).toContain("worker-src 'self' blob:")
    expect(defaultSecurityHeaders['Permissions-Policy']).toContain('geolocation=(self)')
  })

  it('sets immutable 1-year cache for hashed /assets/* bundles', () => {
    const headers = new Headers()
    applyPwaCacheHeaders('/assets/main-AbC12345.js', headers)

    expect(headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
  })
})
