import { describe, expect, it } from 'vitest'
import {
  buildReceiptQrPayload,
  decodeZatcaTlvBase64,
  encodeZatcaTlvBase64,
  generateQrDataUrl,
  generateQrSvg,
} from '@/modules/pos/utils/tlv-qr'
import { formatPosMoney, formatPosQuantity } from '@/modules/pos/utils/pos-format'

describe('POS Receipt TLV QR & Currency Formatting Unit Tests', () => {
  it('encodes and decodes ZATCA TLV Base64 with exact UTF-8 byte lengths for Arabic & English seller names', () => {
    const sellerArabic = 'متجر أبكس للتجارة'
    const encoded = encodeZatcaTlvBase64({
      sellerName: sellerArabic,
      taxNumber: '300123456789003',
      timestampIso: '2026-11-29T01:51:36.612Z',
      totalWithVat: '120.0000',
      vatTotal: '14.7400',
    })

    const decoded = decodeZatcaTlvBase64(encoded)
    expect(decoded).toHaveLength(5)
    expect(decoded[0].tag).toBe(1)
    expect(decoded[0].value).toBe(sellerArabic)
    expect(decoded[0].length).toBe(new TextEncoder().encode(sellerArabic).length)
    expect(decoded[0].length).toBeGreaterThan(sellerArabic.length)
    expect(decoded[1]).toEqual({ tag: 2, length: 15, value: '300123456789003' })
    expect(decoded[3].value).toBe('120.00')
    expect(decoded[4].value).toBe('14.74')
  })

  it('selects ZATCA_TLV when taxNumber is configured and STRUCTURED_TEXT otherwise', () => {
    const withTax = buildReceiptQrPayload({
      sellerName: 'APEX',
      taxNumber: '123456789',
      invoiceNumber: 'POS-001',
      timestampIso: '2026-11-29T01:51:36Z',
      totalWithVat: '120.00',
      vatTotal: '14.00',
    })
    expect(withTax.format).toBe('ZATCA_TLV')

    const withoutTax = buildReceiptQrPayload({
      sellerName: 'APEX',
      taxNumber: null,
      invoiceNumber: 'POS-001',
      timestampIso: '2026-11-29T01:51:36Z',
      totalWithVat: '120.00',
      vatTotal: '0.00',
    })
    expect(withoutTax.format).toBe('STRUCTURED_TEXT')
    expect(withoutTax.payload).toContain('INV:POS-001')
  })

  it('generates real SVG and PNG DataURL QR codes via qrcode', async () => {
    const svg = await generateQrSvg('INV:POS-001|TOT:120.00')
    expect(svg).toContain('<svg')
    expect(svg).toContain('</svg>')

    const dataUrl = await generateQrDataUrl('INV:POS-001|TOT:120.00')
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true)
  })

  it('formats dynamic currencies and quantities accurately without hardcoded $', () => {
    expect(
      formatPosMoney(120, { code: 'EGP', symbol: 'EGP', decimalPlaces: 2 }, { locale: 'en-US' })
    ).toBe('120.00 EGP')
    expect(
      formatPosMoney(120, { code: 'USD', symbol: '$', decimalPlaces: 2 }, { locale: 'en-US' })
    ).toBe('$120.00')
    expect(
      formatPosMoney(15.5, { code: 'SAR', symbol: 'SAR', decimalPlaces: 2 }, { signed: true, locale: 'en-US' })
    ).toBe('+15.50 SAR')
    expect(
      formatPosMoney(-5, { code: 'EGP', symbol: 'EGP', decimalPlaces: 2 }, { signed: true, locale: 'en-US' })
    ).toBe('-5.00 EGP')

    expect(formatPosQuantity('2.0000')).toBe('2')
    expect(formatPosQuantity('1.5000')).toBe('1.5')
    expect(formatPosQuantity('0.2500')).toBe('0.25')
  })
})
