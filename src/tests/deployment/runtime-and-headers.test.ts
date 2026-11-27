import { describe, expect, it } from 'vitest'
import {
  applySecurityHeaders,
  buildContentSecurityPolicy,
  resolveConnectSrcOrigins,
} from '@/lib/security/headers'
import { serializeRuntimeConfig } from '@/lib/runtime-config'

describe('Production Deployment Runtime Config & Security Headers', () => {
  it('dynamically includes custom Supabase HTTP and WebSocket origins in CSP connect-src', () => {
    const origins = resolveConnectSrcOrigins({
      NODE_ENV: 'production',
      VITE_SUPABASE_URL: 'https://supabase.coolify.example.com/some/path',
      CSP_EXTRA_CONNECT_SRC: 'https://api.fleetbase.io, https://metrics.example.com',
    })

    expect(origins).toContain('https://supabase.coolify.example.com')
    expect(origins).toContain('wss://supabase.coolify.example.com')
    expect(origins).toContain('https://api.fleetbase.io')
    expect(origins).toContain('wss://api.fleetbase.io')
    expect(origins).toContain('https://metrics.example.com')
    expect(origins).not.toContain('http://localhost:8001')
    expect(origins).not.toContain('ws://localhost:8001')
  })

  it('builds a full CSP string containing dynamic Supabase connect-src', () => {
    const csp = buildContentSecurityPolicy({
      NODE_ENV: 'production',
      VITE_SUPABASE_URL: 'https://supa.pos.local',
    })

    expect(csp).toContain("worker-src 'self'")
    expect(csp).toContain("manifest-src 'self'")
    expect(csp).toContain('https://supa.pos.local')
    expect(csp).toContain('wss://supa.pos.local')
  })

  it('adds Strict-Transport-Security when request is HTTPS', () => {
    const headers = new Headers()
    applySecurityHeaders(headers, { isHttps: true })

    expect(headers.get('Strict-Transport-Security')).toBe(
      'max-age=31536000; includeSubDomains',
    )
    expect(headers.get('X-Frame-Options')).toBe('DENY')
  })

  it('escapes HTML-sensitive characters in serializeRuntimeConfig to prevent script injection', () => {
    const serialized = serializeRuntimeConfig({
      supabaseUrl: 'https://example.com/?a=1&b=2',
      supabaseKey: '</script><script>alert(1)</script>',
    })

    expect(serialized).not.toContain('</script>')
    expect(serialized).not.toContain('<')
    expect(serialized).not.toContain('>')
    expect(serialized).not.toContain('&')
    expect(JSON.parse(serialized)).toEqual({
      supabaseUrl: 'https://example.com/?a=1&b=2',
      supabaseKey: '</script><script>alert(1)</script>',
    })
  })
})
