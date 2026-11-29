/**
 * ZATCA / MENA TLV Base64 QR Encoder & Real QR Code SVG/DataURL Renderer
 * Uses exact UTF-8 byte lengths (safe for multi-byte Arabic seller names).
 */

import QRCode from 'qrcode'

export interface ZatcaTlvInput {
  sellerName: string
  taxNumber: string
  timestampIso: string
  totalWithVat: string
  vatTotal: string
}

export interface DecodedTlvTag {
  tag: number
  length: number
  value: string
}

function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64')
  }
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function base64ToUint8(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'))
  }
  const binary = atob(base64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

function encodeTlvField(tag: number, value: string): Uint8Array {
  const encoder = new TextEncoder()
  let valueBytes = encoder.encode(value)
  // TLV single-byte length field maxes at 255 bytes
  if (valueBytes.length > 255) {
    valueBytes = valueBytes.slice(0, 255)
  }
  const out = new Uint8Array(2 + valueBytes.length)
  out[0] = tag & 0xff
  out[1] = valueBytes.length & 0xff
  out.set(valueBytes, 2)
  return out
}

/**
 * Encodes standard 5-tag MENA/ZATCA Phase 1 TLV QR payload as Base64.
 * Tag 1: Seller Name
 * Tag 2: Tax / VAT Registration Number
 * Tag 3: ISO-8601 Timestamp
 * Tag 4: Invoice Total (with VAT)
 * Tag 5: VAT Total
 */
export function encodeZatcaTlvBase64(input: ZatcaTlvInput): string {
  const chunks = [
    encodeTlvField(1, input.sellerName.trim()),
    encodeTlvField(2, input.taxNumber.trim()),
    encodeTlvField(3, input.timestampIso.trim()),
    encodeTlvField(4, Number(input.totalWithVat || 0).toFixed(2)),
    encodeTlvField(5, Number(input.vatTotal || 0).toFixed(2)),
  ]
  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0)
  const combined = new Uint8Array(totalLen)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.length
  }
  return uint8ToBase64(combined)
}

/**
 * Decodes a Base64 TLV payload back into tag/length/value entries (useful for verification & tests).
 */
export function decodeZatcaTlvBase64(base64: string): DecodedTlvTag[] {
  const bytes = base64ToUint8(base64)
  const decoder = new TextDecoder()
  const tags: DecodedTlvTag[] = []
  let idx = 0
  while (idx + 2 <= bytes.length) {
    const tag = bytes[idx]
    const length = bytes[idx + 1]
    const start = idx + 2
    const end = Math.min(start + length, bytes.length)
    const value = decoder.decode(bytes.slice(start, end))
    tags.push({ tag, length, value })
    idx = end
  }
  return tags
}

/**
 * Picks ZATCA TLV Base64 when company tax/VAT number is configured, otherwise structured text payload.
 */
export function buildReceiptQrPayload(input: {
  sellerName: string
  taxNumber?: string | null
  invoiceNumber: string
  timestampIso: string
  totalWithVat: string
  vatTotal: string
}): { payload: string; format: 'ZATCA_TLV' | 'STRUCTURED_TEXT' } {
  const cleanTax = input.taxNumber?.trim()
  if (cleanTax) {
    return {
      format: 'ZATCA_TLV',
      payload: encodeZatcaTlvBase64({
        sellerName: input.sellerName || 'POS Store',
        taxNumber: cleanTax,
        timestampIso: input.timestampIso,
        totalWithVat: input.totalWithVat,
        vatTotal: input.vatTotal,
      }),
    }
  }

  return {
    format: 'STRUCTURED_TEXT',
    payload: `INV:${input.invoiceNumber}|TOT:${Number(input.totalWithVat || 0).toFixed(4)}|DT:${input.timestampIso}`,
  }
}

export async function generateQrSvg(payload: string, width = 128): Promise<string> {
  return await QRCode.toString(payload, {
    type: 'svg',
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  })
}

export async function generateQrDataUrl(payload: string, width = 160): Promise<string> {
  return await QRCode.toDataURL(payload, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  })
}
