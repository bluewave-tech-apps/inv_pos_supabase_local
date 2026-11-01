import { describe, it, expect } from 'vitest'
import { sanitizeString, sanitizeObject } from '@/lib/security/sanitize'
import { defaultSecurityHeaders } from '@/lib/security/headers'

describe('Security Baseline', () => {
  it('should sanitize dangerous HTML tags and script injections', () => {
    const malicious = '<script>alert("xss")</script>'
    const sanitized = sanitizeString(malicious)
    expect(sanitized).not.toContain('<script>')
    expect(sanitized).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;&#x2F;script&gt;')
  })

  it('should sanitize nested objects recursively', () => {
    const data = {
      name: '<b>Item</b>',
      meta: {
        note: '<img src=x onerror=alert(1)>',
      },
    }
    const clean = sanitizeObject(data)
    expect(clean.name).toBe('&lt;b&gt;Item&lt;&#x2F;b&gt;')
    expect(clean.meta.note).toContain('&lt;img')
  })

  it('should have essential security headers defined', () => {
    expect(defaultSecurityHeaders['X-Frame-Options']).toBe('DENY')
    expect(defaultSecurityHeaders['X-Content-Type-Options']).toBe('nosniff')
    expect(defaultSecurityHeaders['Content-Security-Policy']).toBeDefined()
  })
})
