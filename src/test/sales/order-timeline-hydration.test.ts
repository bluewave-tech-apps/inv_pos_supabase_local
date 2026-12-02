import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Badge } from '@/components/ui/badge'
import { applyPwaCacheHeaders } from '@/lib/security/headers'
import { OrderTimeline } from '@/modules/sales/components/orders/OrderTimeline'

describe('OrderTimeline HTML nesting & favicon regression', () => {
  it('renders Badge as a <span> element so it never violates <p> phrasing content', () => {
    const html = renderToStaticMarkup(
      React.createElement(Badge, { variant: 'outline' }, 'CONFIRMED'),
    )

    expect(html.startsWith('<span')).toBe(true)
    expect(html.endsWith('</span>')).toBe(true)
    expect(html).not.toContain('<div')
  })

  it('renders OrderTimeline without any <div> nested inside <p>', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderTimeline, {
        order: {
          orderNumber: 'SO-203',
          status: 'CONFIRMED',
          createdAt: '2026-12-02T12:00:00.000Z',
          approvals: [
            {
              id: 'app-1',
              approvalType: 'CREDIT',
              status: 'APPROVED',
              requestReason: 'Within credit limit',
              createdAt: '2026-12-02T12:05:00.000Z',
              decidedAt: '2026-12-02T12:10:00.000Z',
            },
          ],
          fulfillments: [
            {
              id: 'ful-1',
              fulfillmentNumber: 'FUL-101',
              warehouseName: 'Main Warehouse',
              status: 'PACKED',
              createdAt: '2026-12-02T12:15:00.000Z',
            },
          ],
          invoices: [
            {
              id: 'inv-1',
              invoiceNumber: 'INV-203',
              status: 'ISSUED',
              paymentStatus: 'PAID',
              grandTotal: '1250.00',
            },
          ],
        },
      }),
    )

    expect(html).toContain('SO-203')
    expect(html).toContain('CONFIRMED')
    // Match each individual <p>...</p> without crossing </p> boundaries
    const pBlocks = html.match(/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*<\/p>/gi) ?? []
    expect(pBlocks.length).toBeGreaterThan(0)
    for (const block of pBlocks) {
      expect(block).not.toMatch(/<div\b/i)
    }
  })

  it('provides a valid multi-size public/favicon.ico file', () => {
    const faviconPath = path.resolve(process.cwd(), 'public', 'favicon.ico')
    expect(fs.existsSync(faviconPath)).toBe(true)

    const buf = fs.readFileSync(faviconPath)
    expect(buf.length).toBeGreaterThanOrEqual(22)
    expect(buf.readUInt16LE(0)).toBe(0) // reserved
    expect(buf.readUInt16LE(2)).toBe(1) // ICO type
    expect(buf.readUInt16LE(4)).toBeGreaterThanOrEqual(2) // 16x16 & 32x32 frames
  })

  it('applies 24-hour cache headers for /favicon.ico', () => {
    const headers = new Headers()
    applyPwaCacheHeaders('/favicon.ico', headers)
    expect(headers.get('Cache-Control')).toBe('public, max-age=86400')
  })
})
