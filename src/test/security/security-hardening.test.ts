import { afterEach, describe, expect, it, vi } from 'vitest'

const {
  mockInvoiceTemplateFindFirst,
  mockSalesInvoiceFindUnique,
  mockDocumentPrintLogCount,
  mockProductFindMany,
} = vi.hoisted(() => ({
  mockInvoiceTemplateFindFirst: vi.fn(),
  mockSalesInvoiceFindUnique: vi.fn(),
  mockDocumentPrintLogCount: vi.fn(),
  mockProductFindMany: vi.fn(),
}))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    invoiceTemplate: {
      findFirst: mockInvoiceTemplateFindFirst,
      findUnique: vi.fn(),
    },
    salesInvoice: {
      findUnique: mockSalesInvoiceFindUnique,
    },
    documentPrintLog: {
      count: mockDocumentPrintLogCount,
    },
    product: {
      findMany: mockProductFindMany,
    },
  },
}))

import { assertSameOriginRequest } from '@/modules/auth/services/request-guard.server'
import {
  BANKING_ENCRYPTION_USER_ERROR_MESSAGE,
  decryptBankingData,
  encryptBankingData,
  isBankingEncryptionKeyConfigured,
  isBankingEncryptionKeyMissingError,
  sanitizeBankingCryptoError,
} from '@/modules/suppliers/utils/banking-crypto'
import { documentRenderingService } from '@/modules/documents/services/document-rendering.service'
import { ImportExportService } from '@/modules/products/services/import-export.service'
import { shouldPersistQueryKey } from '@/lib/pwa/query-persister'
import { safeJSONStorage } from '@/lib/storage/safeStorage'
import { FleetbaseWebhookService } from '@/modules/fulfillment/services/fleetbase-webhook.service'
import { sanitizeObject } from '@/lib/security/sanitize'

describe('Security Hardening Regression Suite', () => {
  const originalBankingKey = process.env.BANKING_ENCRYPTION_KEY
  const originalEncryptionKey = process.env.ENCRYPTION_KEY

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    if (originalBankingKey === undefined) {
      delete process.env.BANKING_ENCRYPTION_KEY
    } else {
      process.env.BANKING_ENCRYPTION_KEY = originalBankingKey
    }
    if (originalEncryptionKey === undefined) {
      delete process.env.ENCRYPTION_KEY
    } else {
      process.env.ENCRYPTION_KEY = originalEncryptionKey
    }
  })

  describe('CSRF same-origin validation (assertSameOriginRequest)', () => {
    it('allows GET requests even without Origin/Referer', () => {
      const req = new Request('https://pos.example.com/api/products', { method: 'GET' })
      expect(assertSameOriginRequest(req)).toEqual({ ok: true })
    })

    it('allows same-origin state-changing POST requests', () => {
      const req = new Request('https://pos.example.com/_serverFn/test', {
        method: 'POST',
        headers: {
          origin: 'https://pos.example.com',
          cookie: 'sb-token=abc',
        },
      })
      expect(assertSameOriginRequest(req)).toEqual({ ok: true })
    })

    it('rejects cross-origin Origin headers and Sec-Fetch-Site: cross-site on POST', () => {
      const crossOrigin = new Request('https://pos.example.com/_serverFn/test', {
        method: 'POST',
        headers: {
          origin: 'https://evil.attacker.test',
          cookie: 'sb-token=abc',
        },
      })
      expect(assertSameOriginRequest(crossOrigin).ok).toBe(false)

      const crossSite = new Request('https://pos.example.com/api/orders', {
        method: 'POST',
        headers: {
          origin: 'https://pos.example.com',
          'sec-fetch-site': 'cross-site',
          cookie: 'sb-token=abc',
        },
      })
      expect(assertSameOriginRequest(crossSite).ok).toBe(false)
    })

    it('rejects POST requests missing Origin, Referer, and Sec-Fetch-Site: same-origin', () => {
      const req = new Request('https://pos.example.com/_serverFn/test', {
        method: 'POST',
        headers: {
          cookie: 'sb-token=abc',
        },
      })
      expect(assertSameOriginRequest(req).ok).toBe(false)
    })

    it('allows webhooks and pure Bearer API calls without cookies', () => {
      const webhookReq = new Request('https://pos.example.com/api/webhooks/fleetbase', {
        method: 'POST',
      })
      expect(assertSameOriginRequest(webhookReq)).toEqual({ ok: true })

      const bearerReq = new Request('https://pos.example.com/api/events', {
        method: 'POST',
        headers: {
          authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
        },
      })
      expect(assertSameOriginRequest(bearerReq)).toEqual({ ok: true })
    })
  })

  describe('Fail-closed banking encryption (banking-crypto)', () => {
    it('throws BANKING_ENCRYPTION_KEY_MISSING when no encryption key env var is set', () => {
      delete process.env.BANKING_ENCRYPTION_KEY
      delete process.env.ENCRYPTION_KEY

      expect(() => encryptBankingData('1234567890')).toThrow(/BANKING_ENCRYPTION_KEY_MISSING/)
    })

    it('encrypts and decrypts banking secrets when BANKING_ENCRYPTION_KEY is configured', () => {
      process.env.BANKING_ENCRYPTION_KEY = 'unit-test-32-byte-banking-secret!'
      const cipherText = encryptBankingData('SA0380000000608010167519')
      expect(cipherText).not.toContain('SA0380000000608010167519')
      expect(decryptBankingData(cipherText)).toBe('SA0380000000608010167519')
    })

    it('reports banking encryption key configuration status accurately', () => {
      delete process.env.BANKING_ENCRYPTION_KEY
      delete process.env.ENCRYPTION_KEY
      expect(isBankingEncryptionKeyConfigured()).toBe(false)

      process.env.BANKING_ENCRYPTION_KEY = '   '
      expect(isBankingEncryptionKeyConfigured()).toBe(false)

      process.env.BANKING_ENCRYPTION_KEY = 'unit-test-32-byte-banking-secret!'
      expect(isBankingEncryptionKeyConfigured()).toBe(true)

      delete process.env.BANKING_ENCRYPTION_KEY
      process.env.ENCRYPTION_KEY = 'fallback-encryption-key'
      expect(isBankingEncryptionKeyConfigured()).toBe(true)
    })

    it('sanitizes BANKING_ENCRYPTION_KEY_MISSING without leaking env var names and logs server-side', () => {
      delete process.env.BANKING_ENCRYPTION_KEY
      delete process.env.ENCRYPTION_KEY
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      let caught: unknown
      try {
        encryptBankingData('1234567890')
      } catch (err) {
        caught = err
      }

      expect(isBankingEncryptionKeyMissingError(caught)).toBe(true)
      const sanitized = sanitizeBankingCryptoError(caught, 'encrypt')
      expect(sanitized.message).toBe(BANKING_ENCRYPTION_USER_ERROR_MESSAGE)
      expect(sanitized.message).not.toMatch(/BANKING_ENCRYPTION_KEY|ENCRYPTION_KEY/)
      expect(errorSpy).toHaveBeenCalledTimes(1)
      errorSpy.mockRestore()
    })

    it('preserves unrelated errors in sanitizeBankingCryptoError', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const domainError = new Error('Forbidden: Insufficient permissions')

      expect(sanitizeBankingCryptoError(domainError, 'decrypt')).toBe(domainError)
      expect(errorSpy).not.toHaveBeenCalled()
      errorSpy.mockRestore()
    })
  })

  describe('Document rendering XSS escaping & format allowlist', () => {
    it('escapes HTML/script payloads in headers, items, footers and enforces format allowlist', async () => {
      mockInvoiceTemplateFindFirst.mockResolvedValue({
        id: 1n,
        layoutFormat: '"><script>alert(1)</script>',
        headerText: '<script>alert("xss")</script>',
        footerText: '<img src=x onerror=alert(2)>',
        returnPolicyText: '<svg onload=alert(3)>No returns</svg>',
        showTaxBreakdown: true,
      })
      mockSalesInvoiceFindUnique.mockResolvedValue({
        id: 55n,
        invoiceNumber: 'INV-<script>bad</script>',
        grandTotal: { toString: () => '100.0000' },
        taxAmount: { toString: () => '15.0000' },
        lines: [
          {
            inventoryItem: { inventoryCode: '<b>ITEM-1</b><script>evil()</script>' },
            quantity: { toString: () => '2' },
            unitPrice: { toString: () => '50' },
            lineTotal: { toString: () => '100' },
          },
        ],
      })
      mockDocumentPrintLogCount.mockResolvedValue(0)

      const rendered = await documentRenderingService.renderAndPrintDocument({
        companyId: '1',
        documentType: 'SALES_INVOICE',
        documentId: '55',
        recordPrintLog: false,
      })

      expect(rendered.pageWidth).toBe('80mm')
      expect(rendered.html).not.toContain('<script>')
      expect(rendered.html).not.toContain('<img ')
      expect(rendered.html).not.toContain('<svg ')
      expect(rendered.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;&#x2F;script&gt;')
    })
  })

  describe('CSV formula injection protection (ImportExportService.exportCatalog)', () => {
    it('neutralizes leading =, +, -, and @ characters in exported catalog CSV', async () => {
      mockProductFindMany.mockResolvedValue([
        {
          productCode: '=cmd|"/C calc"!A0',
          name: '+SUM(1+1)',
          nameAr: '-2+3',
          category: { code: '@SUM(1,2)', name: 'Normal Category' },
          brand: { code: '=1+1', name: 'Normal Brand' },
          productType: 'PHYSICAL',
          status: 'ACTIVE',
          primarySku: 'SKU-1',
          baseUom: { code: 'EA' },
          hasVariants: false,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
        },
      ])

      const result = await ImportExportService.exportCatalog(1n, {})
      const dataRow = result.csvContent.split('\n')[1]
      expect(dataRow).toContain(`"'=cmd|""/C calc""!A0"`)
      expect(dataRow).toContain(`"'+SUM(1+1)"`)
      expect(dataRow).toContain(`"'-2+3"`)
      expect(dataRow).toContain(`"'@SUM(1,2)"`)
      expect(dataRow).toContain(`"'=1+1"`)
    })
  })

  describe('PWA allowlisted query persistence & SSR storage isolation', () => {
    it('only persists explicitly allowlisted catalog/product query prefixes', () => {
      expect(shouldPersistQueryKey(['products', 'list'])).toBe(true)
      expect(shouldPersistQueryKey(['pos-catalog', 'branch-1'])).toBe(true)
      expect(shouldPersistQueryKey(['categories'])).toBe(true)

      expect(shouldPersistQueryKey(['customers', 'list'])).toBe(false)
      expect(shouldPersistQueryKey(['employees', 'list'])).toBe(false)
      expect(shouldPersistQueryKey(['payments', 'summary'])).toBe(false)
      expect(shouldPersistQueryKey(['auth', 'session'])).toBe(false)
    })

    it('makes safeJSONStorage a pure no-op when window is undefined in SSR', () => {
      vi.stubGlobal('window', undefined)
      safeJSONStorage?.setItem('app_auth_session_v1', JSON.stringify({ state: { token: 'secret' } }))
      expect(safeJSONStorage?.getItem('app_auth_session_v1')).toBeNull()
    })
  })

  describe('Fail-closed Fleetbase webhook signature enforcement', () => {
    it('rejects requests missing signatureHeader or with forged signature', async () => {
      const svc = new FleetbaseWebhookService()
      await expect(
        svc.processInboundWebhook({
          rawPayload: JSON.stringify({
            id: 'evt-1',
            event: 'order.dispatched',
            data: { id: 'ord-1' },
          }),
          webhookSecret: 'secret-123',
        })
      ).rejects.toThrow(/UNAUTHORIZED_WEBHOOK/)

      await expect(
        svc.processInboundWebhook({
          rawPayload: JSON.stringify({
            id: 'evt-2',
            event: 'order.dispatched',
            data: { id: 'ord-1' },
          }),
          signatureHeader: 'ff'.repeat(32),
          webhookSecret: 'secret-123',
        })
      ).rejects.toThrow(/UNAUTHORIZED_WEBHOOK/)
    })
  })

  describe('Prototype pollution guard (sanitizeObject)', () => {
    it('strips __proto__, constructor, and prototype keys while escaping strings', () => {
      const payload = JSON.parse(
        '{"name":"<b>Ada</b>","__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"x":1}}'
      ) as Record<string, unknown>

      const cleaned = sanitizeObject(payload)
      expect(cleaned.name).toBe('&lt;b&gt;Ada&lt;&#x2F;b&gt;')
      expect(Object.prototype.hasOwnProperty.call(cleaned, '__proto__')).toBe(false)
      expect(Object.prototype.hasOwnProperty.call(cleaned, 'constructor')).toBe(false)
      expect(Object.prototype.hasOwnProperty.call(cleaned, 'prototype')).toBe(false)
      expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    })
  })
})
