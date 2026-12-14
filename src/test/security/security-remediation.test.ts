import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  extractClientIp,
} from '@/lib/rate-limit/identity.server'
import {
  getTrustedProxyHops,
  shouldTrustCloudflare,
} from '@/lib/rate-limit/policies.server'
import {
  buildContentSecurityPolicy,
  defaultSecurityHeaders,
  resolveConnectSrcOrigins,
} from '@/lib/security/headers'
import { sanitizeClientErrorMessage } from '@/lib/security/error-sanitizer'
import { assertCompanyScopedFilePath } from '@/modules/inventory/services/inventory-documents.service'
import { verifyCustomerDocumentMagicBytes } from '@/modules/customers/services/customer-notes-docs.service'
import { FleetbaseWebhookService } from '@/modules/fulfillment/services/fleetbase-webhook.service'
import { verifySignedSupportToken } from '@/modules/tenant-context/services/support-session.server'

const ROOT = process.cwd()

describe('Comprehensive Security Remediation Regression Suite', () => {
  const originalEnv = { ...process.env }

  afterEach(() => {
    vi.restoreAllMocks()
    process.env = { ...originalEnv }
  })

  describe('Wave 5: Proxy IP Resolution & Anti-Spoofing', () => {
    it('ignores CF-Connecting-IP unless TRUST_CLOUDFLARE is explicitly enabled', () => {
      const req = new Request('https://pos.example.com/api/auth', {
        headers: {
          'cf-connecting-ip': '1.2.3.4',
          'x-forwarded-for': '203.0.113.50, 10.0.0.2',
        },
      })

      expect(shouldTrustCloudflare({ TRUST_CLOUDFLARE: undefined })).toBe(false)
      expect(shouldTrustCloudflare({ TRUST_CLOUDFLARE: 'true' })).toBe(true)

      // Default 1 trusted proxy hop strips rightmost proxy? Wait: length 2 - 1 = index 1,
      // wait with trustedProxyHops=2 it selects client at index 0; with trustedProxyHops=1 (single proxy appends client IP) selects rightmost hop.
      expect(extractClientIp(req, true, { trustCloudflare: false, trustedProxyHops: 1 })).toBe('10.0.0.2')
      expect(extractClientIp(req, true, { trustCloudflare: false, trustedProxyHops: 2 })).toBe('203.0.113.50')
      expect(extractClientIp(req, true, { trustCloudflare: true })).toBe('1.2.3.4')
    })

    it('defaults TRUSTED_PROXY_HOPS to 1 and clamps invalid values', () => {
      expect(getTrustedProxyHops({})).toBe(1)
      expect(getTrustedProxyHops({ TRUSTED_PROXY_HOPS: '2' })).toBe(2)
      expect(getTrustedProxyHops({ TRUSTED_PROXY_HOPS: '-5' })).toBe(1)
      expect(getTrustedProxyHops({ TRUSTED_PROXY_HOPS: '999' })).toBe(1)
    })
  })

  describe('Wave 5: Hardened Security Headers & CSP', () => {
    it('includes COOP, CORP, base-uri, form-action, and object-src restrictions', () => {
      expect(defaultSecurityHeaders['Cross-Origin-Opener-Policy']).toBe('same-origin')
      expect(defaultSecurityHeaders['Cross-Origin-Resource-Policy']).toBe('same-origin')
      expect(defaultSecurityHeaders['X-Frame-Options']).toBe('DENY')
      expect(defaultSecurityHeaders['X-Content-Type-Options']).toBe('nosniff')

      const csp = buildContentSecurityPolicy({ NODE_ENV: 'production' })
      expect(csp).toContain("base-uri 'self'")
      expect(csp).toContain("form-action 'self'")
      expect(csp).toContain("object-src 'none'")
      expect(csp).toContain("frame-ancestors 'none'")
    })

    it('strips plaintext http:// and ws:// origins from connect-src in production', () => {
      const origins = resolveConnectSrcOrigins({
        NODE_ENV: 'production',
        VITE_SUPABASE_URL: 'http://insecure.supabase.local:8001',
        SUPABASE_URL: 'https://db.example.com',
        CSP_EXTRA_CONNECT_SRC: 'http://bad.example.com https://good.example.com',
      })
      expect(origins).not.toContain('http://localhost:8001')
      expect(origins).not.toContain('ws://localhost:8001')
      expect(origins).not.toContain('http://insecure.supabase.local:8001')
      expect(origins).not.toContain('http://bad.example.com')
      expect(origins).toContain('https://db.example.com')
      expect(origins).toContain('wss://db.example.com')
      expect(origins).toContain('https://good.example.com')
    })
  })

  describe('Wave 3: Error Sanitization, Storage Scope & Magic Bytes', () => {
    it('suppresses Prisma codes, SQLSTATE, raw SQL, and connection strings', () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const prismaErr = Object.assign(new Error('Invalid `prisma.user.findMany()` invocation'), {
        name: 'PrismaClientKnownRequestError',
        code: 'P2002',
      })
      expect(sanitizeClientErrorMessage(prismaErr)).toEqual({
        message: 'Internal server error',
        isInternalError: true,
      })
      expect(
        sanitizeClientErrorMessage('postgres://postgres:secret@db:5432/app'),
      ).toEqual({
        message: 'Internal server error',
        isInternalError: true,
      })
      expect(sanitizeClientErrorMessage(new Error('Coupon has expired'))).toEqual({
        message: 'Coupon has expired',
        isInternalError: false,
      })
      errSpy.mockRestore()
    })

    it('enforces company prefix and blocks traversal on inventory document paths', () => {
      expect(assertCompanyScopedFilePath(42n, '42/item-1/msds.pdf')).toBe('42/item-1/msds.pdf')
      expect(() => assertCompanyScopedFilePath(42n, '99/item-1/msds.pdf')).toThrow(/FORBIDDEN/)
      expect(() => assertCompanyScopedFilePath(42n, '42/../99/secret.pdf')).toThrow(/Invalid document file path/)
      expect(() => assertCompanyScopedFilePath(42n, '/etc/passwd')).toThrow(/Invalid document file path/)
      expect(() => assertCompanyScopedFilePath(42n, '42\\secret.pdf')).toThrow(/Invalid document file path/)
    })

    it('verifies file magic bytes against declared MIME type', () => {
      expect(verifyCustomerDocumentMagicBytes(Buffer.from('%PDF-1.7\n...'), 'application/pdf')).toBe(true)
      expect(verifyCustomerDocumentMagicBytes(Buffer.from('<script>alert(1)</script>'), 'application/pdf')).toBe(false)
      expect(verifyCustomerDocumentMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg')).toBe(true)
      expect(verifyCustomerDocumentMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png')).toBe(true)
      expect(verifyCustomerDocumentMagicBytes(Buffer.from('RIFF1234WEBP'), 'image/webp')).toBe(true)
      expect(verifyCustomerDocumentMagicBytes(Buffer.from('<html></html>'), 'text/html')).toBe(false)
    })
  })

  describe('Wave 1: Support Session Signing & Webhook Verification Order', () => {
    it('fails closed in production when SUPPORT_SESSION_SECRET is missing or short', () => {
      process.env.NODE_ENV = 'production'
      process.env.DATABASE_URL = 'postgresql://postgres:secret@localhost:5432/db'
      delete process.env.SUPPORT_SESSION_SECRET

      const fakeToken = `${'a'.repeat(8)}-1111-4111-8111-${'b'.repeat(12)}.${'c'.repeat(64)}`
      expect(() => verifySignedSupportToken(fakeToken)).toThrow(/SUPPORT_SESSION_SECRET must be configured in production/)

      process.env.SUPPORT_SESSION_SECRET = 'too-short'
      expect(() => verifySignedSupportToken(fakeToken)).toThrow(/at least 32 characters/)
    })

    it('verifies Fleetbase HMAC signature BEFORE JSON.parse and enforces replay window', async () => {
      const svc = new FleetbaseWebhookService()
      await expect(
        svc.processInboundWebhook({
          rawPayload: '{not-valid-json',
          signatureHeader: 'deadbeef',
          webhookSecret: 'super-secret-webhook-key-32-chars',
        }),
      ).rejects.toThrow(/UNAUTHORIZED_WEBHOOK/)

      const stalePayload = JSON.stringify({
        event: 'shipment.updated',
        id: 'evt_1',
        created_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
        data: { id: 'shp_1', status: 'in_transit' },
      })
      const secret = 'super-secret-webhook-key-32-chars'
      const validSig = crypto.createHmac('sha256', secret).update(stalePayload).digest('hex')
      await expect(
        svc.processInboundWebhook({
          rawPayload: stalePayload,
          signatureHeader: validSig,
          webhookSecret: secret,
        }),
      ).rejects.toThrow(/UNAUTHORIZED_WEBHOOK: Webhook timestamp outside acceptable freshness window/)
    })
  })

  describe('Wave 1-5: Static Security Controls & RLS Migration Verification', () => {
    it('removes hardcoded credentials and permissive auth bypasses from source files', () => {
      const fleetbaseClient = fs.readFileSync(
        path.join(ROOT, 'src/modules/fulfillment/services/fleetbase-client.service.ts'),
        'utf8',
      )
      expect(fleetbaseClient).not.toMatch(/flb_live_/i)
      expect(fleetbaseClient).not.toContain('VITE_FLEETBASE_KEY')

      const bootstrap = fs.readFileSync(path.join(ROOT, 'scripts/bootstrap-super-admin.ts'), 'utf8')
      expect(bootstrap).not.toContain('Admin@2026')
      expect(bootstrap).not.toContain('admin@inventorypos.local')

      const cleanup = fs.readFileSync(path.join(ROOT, 'scripts/cleanup-test-data.ts'), 'utf8')
      expect(cleanup).not.toContain('VITE_SUPABASE_SECRET_KEY')

      const supplierAuth = fs.readFileSync(
        path.join(ROOT, 'src/modules/suppliers/utils/supplier-auth.server.ts'),
        'utf8',
      )
      expect(supplierAuth).not.toContain('suppliers.bank.*')
      expect(supplierAuth).toContain('requireAuthenticatedContext')

      const edgeFn = fs.readFileSync(path.join(ROOT, 'supabase/functions/hello/index.ts'), 'utf8')
      expect(edgeFn).not.toContain("'Access-Control-Allow-Origin': '*'")

      const prodServer = fs.readFileSync(path.join(ROOT, 'scripts/prod-server.mjs'), 'utf8')
      expect(prodServer).toContain('DEFAULT_MAX_BODY_BYTES = 2 * 1024 * 1024')
      expect(prodServer).toContain("rawUrl.startsWith('//')")
      expect(prodServer).toContain('req.destroy()')
    })

    it('enables RLS, revokes anon, and drops permissive USING (true) policies in migration SQL', () => {
      const sqlPath = path.join(
        ROOT,
        'prisma/migrations/20261214000001_security_rls_core_and_tightening/migration.sql',
      )
      const sql = fs.readFileSync(sqlPath, 'utf8')

      expect(sql).toContain('FROM anon;')
      expect(sql).toContain('REVOKE UPDATE, DELETE ON TABLE public.security_audit_logs FROM PUBLIC, authenticated;')
      expect(sql).toContain('ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;')
      expect(sql).toContain('ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;')
      expect(sql).toContain('ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;')
      expect(sql).toContain('public.current_company_id()')
      expect(sql).toContain('DROP POLICY IF EXISTS')
      // Only service_role_all policy should contain USING (true); no authenticated policy should
      const authTrueMatches = sql.match(/TO authenticated[\s\S]{0,120}USING\s*\(\s*true\s*\)/gi)
      expect(authTrueMatches).toBeNull()
    })
  })
})
