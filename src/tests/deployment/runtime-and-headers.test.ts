import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applySecurityHeaders,
  buildContentSecurityPolicy,
  resolveConnectSrcOrigins,
} from '@/lib/security/headers'
import {
  readBrowserRuntimeConfig,
  RUNTIME_CONFIG_ELEMENT_ID,
  serializeRuntimeConfig,
} from '@/lib/runtime-config'

describe('Production Deployment Runtime Config & Security Headers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })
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

  it('includes self-hosted Coolify sslip.io HTTPS and WSS origins in production connect-src', () => {
    const origins = resolveConnectSrcOrigins({
      NODE_ENV: 'production',
      VITE_SUPABASE_URL:
        'https://supabasekong-rulbwcoscncgpuq6ghnsoriu.79.72.6.5.sslip.io',
      SUPABASE_URL:
        'https://supabasekong-rulbwcoscncgpuq6ghnsoriu.79.72.6.5.sslip.io',
    })

    expect(origins).toContain(
      'https://supabasekong-rulbwcoscncgpuq6ghnsoriu.79.72.6.5.sslip.io',
    )
    expect(origins).toContain(
      'wss://supabasekong-rulbwcoscncgpuq6ghnsoriu.79.72.6.5.sslip.io',
    )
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

  it('reads and caches runtime config from the JSON script element in the DOM', () => {
    const config = {
      supabaseUrl: 'https://supa.pos.local/?a=1&b=2',
      supabaseKey: 'sb_publishable_test_key',
    }
    const serialized = serializeRuntimeConfig(config)
    // Simulate browser HTML parser decoding \u003c / \u003e / \u0026 inside <script type="application/json">
    const scriptTextContent = JSON.stringify(config)
    expect(serialized).not.toContain('<')

    const mockWindow: Record<string, unknown> = {}
    const getElementById = vi.fn((id: string) =>
      id === RUNTIME_CONFIG_ELEMENT_ID ? { textContent: scriptTextContent } : null,
    )

    vi.stubGlobal('window', mockWindow)
    vi.stubGlobal('document', { getElementById })

    expect(readBrowserRuntimeConfig()).toEqual(config)
    expect(mockWindow.__APP_CONFIG__).toEqual(config)
    expect(getElementById).toHaveBeenCalledTimes(1)

    // Subsequent calls return the cached window.__APP_CONFIG__ without re-querying the DOM
    expect(readBrowserRuntimeConfig()).toEqual(config)
    expect(getElementById).toHaveBeenCalledTimes(1)
  })

  it('prefers pre-existing window.__APP_CONFIG__ over DOM lookup', () => {
    const preExisting = {
      supabaseUrl: 'https://override.pos.local',
      supabaseKey: 'override-key',
    }
    const getElementById = vi.fn()

    vi.stubGlobal('window', { __APP_CONFIG__: preExisting })
    vi.stubGlobal('document', { getElementById })

    expect(readBrowserRuntimeConfig()).toEqual(preExisting)
    expect(getElementById).not.toHaveBeenCalled()
  })
})
