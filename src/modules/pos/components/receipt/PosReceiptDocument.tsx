/**
 * Unified Authoritative POS Receipt & Formal Tax Invoice Renderer
 * Supports:
 *  - Thermal 80mm (302px) & 58mm (220px) high-contrast receipt layouts
 *  - Formal A4 & A5 Tax Invoice layouts
 *  - Active App Locale (EN LTR / AR RTL) + Bilingual (AR + EN) mode
 *  - Arabic-safe typography (.receipt-sans for prose, .font-mono-numbers for amounts/codes)
 *  - Real scannable ZATCA/MENA TLV Base64 QR Code rendered via qrcode
 */

import React, { useEffect, useState } from 'react'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { formatPosDateTime, formatPosMoney, formatPosQuantity, type PosCurrencyInfo } from '../../utils/pos-format'
import { buildReceiptQrPayload, generateQrDataUrl } from '../../utils/tlv-qr'
import type { PosPaperSize } from '../../utils/pos-print'
import type { TaxDocumentSummaryItem, TaxLineBreakdownItem } from '@/modules/taxes/types/tax.types'

export interface PosReceiptLinePayload {
  name: string
  sku: string
  uom?: string | null
  qty: string
  price: string
  originalUnitPrice?: string | null
  discount: string
  promotionDiscount?: string
  manualDiscount?: string
  tax: string
  taxRatePercent?: string
  taxInclusive?: boolean
  taxes?: TaxLineBreakdownItem[]
  total: string
  warehouseId?: string
}

export interface PosReceiptPayloadDto {
  receiptNumber: string
  salesOrderNumber?: string | null
  companyName: string
  companyLegalName?: string | null
  companyTaxNumber?: string | null
  companyRegistrationNumber?: string | null
  companyPhone?: string | null
  companyEmail?: string | null
  companyWebsite?: string | null
  branchName: string
  branchPhone?: string | null
  branchEmail?: string | null
  branchAddress?: string | null
  storeName?: string | null
  cashierName: string
  terminalCode: string
  customerName?: string | null
  customerCode?: string | null
  customerPhone?: string | null
  customerTaxNumber?: string | null
  receiptHeader?: string | null
  receiptFooter?: string | null
  logoUrl?: string | null
  returnPolicyText?: string | null
  showQrCode?: boolean
  date: string
  currency?: PosCurrencyInfo
  paymentStatus?: string
  invoiceStatus?: string
  paidAmount?: string
  balanceDue?: string
  totalTendered?: string
  isReprint?: boolean
  reprintCount?: number
  receiptSettings?: {
    defaultPaperSize: 'THERMAL_80MM' | 'THERMAL_58MM' | 'A4' | 'A5'
    showCashierName: boolean
    showTaxBreakdown: boolean
    autoPrintAfterCheckout: boolean
    reprintRequiresManager: boolean
  }
  lines: PosReceiptLinePayload[]
  subtotal: string
  tax: string
  taxSummary?: TaxDocumentSummaryItem[]
  discount: string
  total: string
  payments: Array<{
    method: string
    code?: string | null
    name?: string | null
    nameAr?: string | null
    amount: string
    reference?: string | null
  }>
  changeDue: string
  qrCodeData: string
  qrCodeTlv?: string | null
}

export interface PosReceiptDeliverySnapshot {
  deliveryMethod?: string
  fulfillmentStatus?: string
  pickupVerificationCode?: string | null
  trackingNumber?: string | null
  recipientName?: string
  recipientPhone?: string
  deliveryAddress?: string
}

export interface PosReceiptDocumentProps {
  receipt: PosReceiptPayloadDto
  paperSize?: Exclude<PosPaperSize, 'A4_LANDSCAPE'>
  bilingual?: boolean
  isReprint?: boolean
  reprintCopyNumber?: number
  deliveryInfo?: PosReceiptDeliverySnapshot
  showCashierNameOverride?: boolean
  showTaxBreakdownOverride?: boolean
  onQrReady?: () => void
}

function paymentMethodLabel(
  payment: { method: string; code?: string | null; name?: string | null; nameAr?: string | null },
  isAr: boolean,
  bilingual: boolean
): string {
  const canonicalEn = payment.name?.trim()
  const canonicalAr = payment.nameAr?.trim()
  if (canonicalEn || canonicalAr) {
    if (bilingual) {
      if (canonicalEn && canonicalAr && canonicalEn !== canonicalAr) {
        return `${canonicalEn} / ${canonicalAr}`
      }
      return canonicalAr || canonicalEn || payment.method
    }
    return isAr ? canonicalAr || canonicalEn || payment.method : canonicalEn || canonicalAr || payment.method
  }
  const map: Record<string, [string, string]> = {
    CASH: ['Cash', 'نقداً'],
    CARD: ['Card', 'بطاقة'],
    MOBILE_WALLET: ['Mobile Wallet', 'محفظة إلكترونية'],
    BANK_TRANSFER: ['Bank Transfer', 'تحويل بنكي'],
    STORE_CREDIT: ['Store Credit', 'رصيد متجر'],
    GIFT_CARD: ['Gift Card', 'بطاقة هدية'],
    OTHER: ['Other', 'أخرى'],
  }
  const pair = map[payment.method]
  if (!pair) return payment.code || payment.method
  if (bilingual) return `${pair[0]} / ${pair[1]}`
  return isAr ? pair[1] : pair[0]
}

export const PosReceiptDocument: React.FC<PosReceiptDocumentProps> = ({
  receipt,
  paperSize = receipt.receiptSettings?.defaultPaperSize ?? 'THERMAL_80MM',
  bilingual = false,
  isReprint = receipt.isReprint ?? false,
  reprintCopyNumber,
  deliveryInfo,
  showCashierNameOverride,
  showTaxBreakdownOverride,
  onQrReady,
}) => {
  const { language, isRtl } = useLanguage()
  const isAr = language === 'ar' || isRtl
  const [qrDataUrl, setQrDataUrl] = useState<string>('')

  const showCashier =
    showCashierNameOverride ?? receipt.receiptSettings?.showCashierName ?? true
  const showTax =
    showTaxBreakdownOverride ?? receipt.receiptSettings?.showTaxBreakdown ?? true

  const currency: PosCurrencyInfo = receipt.currency ?? {
    code: 'USD',
    symbol: '$',
    decimalPlaces: 2,
  }
  const locale = isAr ? 'ar-EG' : 'en-US'
  const money = (v: number | string | null | undefined) =>
    formatPosMoney(v, currency, { locale: 'en-US' })

  const lbl = (en: string, ar: string): string => {
    if (bilingual) return `${en} / ${ar}`
    return isAr ? ar : en
  }

  const qrResolved = React.useMemo(() => {
    if (receipt.qrCodeTlv) {
      return { payload: receipt.qrCodeTlv, format: 'ZATCA_TLV' as const }
    }
    return buildReceiptQrPayload({
      sellerName: receipt.companyName || receipt.companyLegalName || 'POS Store',
      taxNumber: receipt.companyTaxNumber,
      invoiceNumber: receipt.receiptNumber,
      timestampIso: receipt.date,
      totalWithVat: receipt.total,
      vatTotal: receipt.tax,
    })
  }, [
    receipt.qrCodeTlv,
    receipt.companyName,
    receipt.companyLegalName,
    receipt.companyTaxNumber,
    receipt.receiptNumber,
    receipt.date,
    receipt.total,
    receipt.tax,
  ])

  const showQr = receipt.showQrCode !== false

  useEffect(() => {
    let active = true
    if (!showQr) {
      setQrDataUrl('')
      onQrReady?.()
      return
    }
    const width = paperSize === 'THERMAL_58MM' ? 116 : paperSize === 'THERMAL_80MM' ? 140 : 132
    generateQrDataUrl(qrResolved.payload, width)
      .then((url) => {
        if (active) {
          setQrDataUrl(url)
          onQrReady?.()
        }
      })
      .catch(() => {
        if (active) {
          setQrDataUrl('')
          onQrReady?.()
        }
      })
    return () => {
      active = false
    }
  }, [qrResolved.payload, paperSize, showQr])

  const isThermal = paperSize === 'THERMAL_80MM' || paperSize === 'THERMAL_58MM'
  const is58mm = paperSize === 'THERMAL_58MM'
  const isA5 = paperSize === 'A5'
  const effectiveDir = bilingual ? 'ltr' : isAr ? 'rtl' : 'ltr'

  const subtotalNum = Number(receipt.subtotal || 0)
  const discountNum = Number(receipt.discount || 0)
  const taxNum = Number(receipt.tax || 0)
  const totalNum = Number(receipt.total || 0)
  const changeNum = Number(receipt.changeDue || 0)
  const balanceNum = Number(receipt.balanceDue || 0)
  const paidNum = Number(receipt.paidAmount ?? receipt.total)
  const copyLabel =
    reprintCopyNumber && reprintCopyNumber > 0
      ? `#${reprintCopyNumber}`
      : receipt.reprintCount && receipt.reprintCount > 0
        ? `#${receipt.reprintCount}`
        : ''

  if (isThermal) {
    return (
      <article
        dir={effectiveDir}
        className={`receipt-sans mx-auto bg-white text-slate-950 border border-slate-200 shadow-sm print:border-0 print:shadow-none ${
          is58mm ? 'w-[58mm] max-w-[224px] p-2.5 text-[10.5px]' : 'w-[80mm] max-w-[308px] p-4 text-[11.5px]'
        } leading-snug`}
      >
        {/* Reprint / Copy Banner */}
        {isReprint && (
          <div className="mb-2.5 border border-slate-900 bg-slate-100 py-1 px-2 text-center text-[10px] font-bold uppercase tracking-wider">
            {lbl(`COPY / REPRINT ${copyLabel}`.trim(), `نسخة طبق الأصل ${copyLabel}`.trim())}
          </div>
        )}

        {/* Store & Tax Identity Header */}
        <header className="text-center pb-2.5 border-b border-dashed border-slate-400 space-y-0.5">
          {receipt.logoUrl && (
            <div className="pb-1 flex justify-center">
              <img
                src={receipt.logoUrl}
                alt={receipt.companyName}
                className="max-h-12 max-w-[140px] object-contain"
              />
            </div>
          )}
          <h2
            dir="auto"
            className={`font-extrabold tracking-tight text-slate-950 ${
              is58mm ? 'text-sm' : 'text-base'
            }`}
          >
            {receipt.companyName || receipt.companyLegalName || 'POS STORE'}
          </h2>
          {receipt.branchName && (
            <p dir="auto" className="font-semibold text-slate-800">
              {receipt.branchName}
              {receipt.storeName && receipt.storeName !== receipt.branchName
                ? ` — ${receipt.storeName}`
                : ''}
            </p>
          )}
          {receipt.branchAddress && (
            <p dir="auto" className="text-[10px] text-slate-600 leading-tight">
              {receipt.branchAddress}
            </p>
          )}
          {(receipt.branchPhone || receipt.companyPhone) && (
            <p className="font-mono-numbers text-[10px] text-slate-700">
              {lbl('Tel', 'هاتف')}: {receipt.branchPhone || receipt.companyPhone}
            </p>
          )}
          {(receipt.companyTaxNumber || receipt.companyRegistrationNumber) && (
            <div className="pt-0.5 text-[9.5px] text-slate-700 space-y-0.5">
              {receipt.companyTaxNumber && (
                <div>
                  {lbl('VAT / Tax #', 'الرقم الضريبي')}:{' '}
                  <span className="font-mono-numbers font-semibold">
                    {receipt.companyTaxNumber}
                  </span>
                </div>
              )}
              {receipt.companyRegistrationNumber && (
                <div>
                  {lbl('CR #', 'السجل التجاري')}:{' '}
                  <span className="font-mono-numbers">{receipt.companyRegistrationNumber}</span>
                </div>
              )}
            </div>
          )}
          {receipt.receiptHeader && (
            <p
              dir="auto"
              className="pt-1.5 text-[11px] font-medium text-slate-800 leading-relaxed"
            >
              {receipt.receiptHeader}
            </p>
          )}
        </header>

        {/* Document Type Badge */}
        <div className="py-1.5 border-b border-dashed border-slate-400 text-center">
          <div className="font-bold uppercase tracking-wide text-[11px]">
            {receipt.companyTaxNumber
              ? lbl('Simplified Tax Invoice', 'فاتورة ضريبية مبسطة')
              : lbl('Sales Receipt', 'إيصال مبيعات')}
          </div>
          {receipt.paymentStatus && receipt.paymentStatus !== 'PAID' && (
            <div className="mt-0.5 inline-block border border-border px-1.5 py-0.5 text-[9.5px] font-bold uppercase">
              {receipt.paymentStatus}
            </div>
          )}
        </div>

        {/* Receipt Metadata */}
        <section className="py-2 border-b border-dashed border-slate-400 space-y-1 text-[10.5px]">
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">{lbl('Receipt #', 'رقم الفاتورة')}:</span>
            <span className="font-mono-numbers font-bold text-slate-950 text-end">
              {receipt.receiptNumber}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">{lbl('Date', 'التاريخ')}:</span>
            <span className="font-mono-numbers text-slate-900 text-end">
              {formatPosDateTime(receipt.date, locale)}
            </span>
          </div>
          {receipt.terminalCode && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">{lbl('Terminal', 'نقطة البيع')}:</span>
              <span className="font-mono-numbers text-slate-900 text-end">
                {receipt.terminalCode}
              </span>
            </div>
          )}
          {showCashier && receipt.cashierName && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">{lbl('Cashier', 'الكاشير')}:</span>
              <span dir="auto" className="font-medium text-slate-900 text-end">
                {receipt.cashierName}
              </span>
            </div>
          )}
          {receipt.customerName && receipt.customerName !== 'Walk-in Customer' && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">{lbl('Customer', 'العميل')}:</span>
              <span dir="auto" className="font-medium text-slate-900 text-end">
                {receipt.customerName}
                {receipt.customerPhone ? ` (${receipt.customerPhone})` : ''}
              </span>
            </div>
          )}
        </section>

        {/* Optional Pickup / Delivery Snapshot */}
        {deliveryInfo?.deliveryMethod && deliveryInfo.deliveryMethod !== 'IMMEDIATE_SALE' && (
          <section className="my-2 border border-border bg-slate-50 p-2 text-center space-y-1">
            <div className="font-bold uppercase tracking-wide text-[10.5px]">
              {deliveryInfo.deliveryMethod === 'CUSTOMER_PICKUP'
                ? lbl('Store Pickup', 'استلام من المتجر')
                : lbl('Delivery Order', 'طلب توصيل')}
            </div>
            {deliveryInfo.pickupVerificationCode && (
              <div className="border border-slate-900 bg-white py-1 px-2 font-mono-numbers font-bold text-xs tracking-widest">
                {lbl('Code', 'الكود')}: {deliveryInfo.pickupVerificationCode}
              </div>
            )}
            {deliveryInfo.trackingNumber && (
              <div className="font-mono-numbers text-[10px]">
                {lbl('Tracking', 'التتبع')}: {deliveryInfo.trackingNumber}
              </div>
            )}
            {deliveryInfo.deliveryAddress && (
              <div dir="auto" className="text-[10px] text-slate-700">
                {deliveryInfo.recipientName} ({deliveryInfo.recipientPhone}) — {deliveryInfo.deliveryAddress}
              </div>
            )}
          </section>
        )}

        {/* Line Items */}
        <section className="py-2 border-b border-dashed border-slate-400">
          <div className="flex justify-between pb-1 mb-1.5 border-b border-slate-300 text-[10px] font-bold uppercase text-slate-700">
            <span>{lbl('Item', 'الصنف')}</span>
            <span>{lbl('Total', 'الإجمالي')}</span>
          </div>
          <div className="space-y-2">
            {receipt.lines.map((l, idx) => {
              const lineDisc = Number(l.discount || 0)
              const lineTax = Number(l.tax || 0)
              return (
                <div key={idx} className="space-y-0.5">
                  <div className="flex justify-between items-start gap-2">
                    <div dir="auto" className="font-semibold text-slate-950 leading-tight">
                      {l.name}
                    </div>
                    <span className="font-mono-numbers font-semibold text-slate-950 shrink-0">
                      {money(l.total)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-slate-600">
                    <span className="font-mono-numbers">
                      {formatPosQuantity(l.qty)}
                      {l.uom ? ` ${l.uom}` : ''} × {money(l.price)}
                      {l.sku ? ` · ${l.sku}` : ''}
                    </span>
                    {lineDisc > 0 && (
                      <span className="font-mono-numbers font-medium text-slate-800">
                        {lbl('Disc', 'خصم')} -{money(lineDisc)}
                      </span>
                    )}
                  </div>
                  {showTax && lineTax > 0 && (
                    <div className="text-[9.5px] text-muted-foreground font-mono-numbers">
                      {lbl('VAT', 'ضريبة')} {l.taxRatePercent ? `(${l.taxRatePercent}%) ` : ''}
                      {money(lineTax)}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Financial Summary */}
        <section className="py-2.5 border-b border-dashed border-slate-400 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-700">{lbl('Subtotal', 'المجموع الفرعي')}</span>
            <span className="font-mono-numbers font-medium">{money(subtotalNum)}</span>
          </div>
          {discountNum > 0 && (
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-700">{lbl('Total Discount', 'إجمالي الخصم')}</span>
              <span className="font-mono-numbers font-medium">-{money(discountNum)}</span>
            </div>
          )}
          {showTax && (
            receipt.taxSummary && receipt.taxSummary.length > 0 ? (
              <div className="space-y-0.5">
                {receipt.taxSummary.map((ts, idx) => (
                  <div key={`${ts.taxCode}-${idx}`} className="flex justify-between text-[10.5px]">
                    <span className="text-slate-600">
                      {ts.taxName} ({Number(ts.appliedRate).toFixed(2)}%)
                    </span>
                    <span className="font-mono-numbers font-medium">{money(ts.taxAmount)}</span>
                  </div>
                ))}
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-700">{lbl('Total Tax', 'إجمالي الضريبة')}</span>
                  <span className="font-mono-numbers font-medium">{money(taxNum)}</span>
                </div>
              </div>
            ) : (
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-700">{lbl('Tax (VAT)', 'ضريبة القيمة المضافة')}</span>
                <span className="font-mono-numbers font-medium">{money(taxNum)}</span>
              </div>
            )
          )}
          <div className="flex justify-between items-baseline pt-1.5 mt-1 border-t-2 border-slate-950 font-extrabold text-sm">
            <span>{lbl('TOTAL', 'الإجمالي')}</span>
            <span className="font-mono-numbers text-base">{money(totalNum)}</span>
          </div>
        </section>

        {/* Tenders & Change Due */}
        <section className="py-2 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-700">
            {lbl('Payment Tenders', 'طرق الدفع')}
          </div>
          {receipt.payments.map((p, idx) => (
            <div key={idx} className="flex justify-between gap-2">
              <span className="text-slate-800">
                {paymentMethodLabel(p, isAr, bilingual)}
                {p.reference ? (
                  <span className="font-mono-numbers text-[10px] text-slate-600">
                    {' '}
                    ({p.reference})
                  </span>
                ) : null}
              </span>
              <span className="font-mono-numbers font-medium">{money(p.amount)}</span>
            </div>
          ))}
          {changeNum > 0 && (
            <div className="flex justify-between font-bold pt-1 border-t border-dotted border-slate-300">
              <span>{lbl('Change Due', 'الباقي للعميل')}</span>
              <span className="font-mono-numbers">{money(changeNum)}</span>
            </div>
          )}
          {balanceNum > 0 && (
            <div className="flex justify-between font-bold pt-1 border-t border-dotted border-slate-300">
              <span>{lbl('Balance Due', 'المتبقي المستحق')}</span>
              <span className="font-mono-numbers">{money(balanceNum)}</span>
            </div>
          )}
        </section>

        {/* Real Scannable QR Code */}
        {showQr && (
          <section className="py-3 text-center space-y-1.5 print-break-inside-avoid">
            <div className="inline-flex flex-col items-center rounded border border-slate-300 bg-white p-2">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR ${receipt.receiptNumber}`}
                  className={is58mm ? 'h-24 w-24' : 'h-28 w-28'}
                />
              ) : (
                <div className="h-24 w-24 flex items-center justify-center text-[10px] text-muted-foreground">
                  QR
                </div>
              )}
            </div>
            <p className="font-mono-numbers text-[9.5px] text-slate-600 tracking-tight">
              {receipt.receiptNumber}
              {qrResolved.format === 'ZATCA_TLV' ? ' · E-Receipt TLV' : ''}
            </p>
          </section>
        )}

        {/* Footer Policy */}
        <footer className="pt-2 border-t border-dashed border-slate-400 text-center space-y-1">
          {receipt.receiptFooter ? (
            <p dir="auto" className="text-[10.5px] text-slate-700 leading-relaxed font-medium">
              {receipt.receiptFooter}
            </p>
          ) : (
            <p className="text-[10px] text-slate-600">
              {lbl('Thank you for shopping with us!', 'شكراً لتسوقكم معنا!')}
            </p>
          )}
          {receipt.returnPolicyText &&
            receipt.returnPolicyText.trim() !== (receipt.receiptFooter ?? '').trim() && (
              <p dir="auto" className="text-[9.5px] text-slate-600 leading-snug pt-0.5">
                {receipt.returnPolicyText}
              </p>
            )}
          {receipt.companyWebsite && (
            <p className="font-mono-numbers text-[9.5px] text-muted-foreground">
              {receipt.companyWebsite}
            </p>
          )}
        </footer>
      </article>
    )
  }

  /* ============================================================================
   * FORMAL TAX INVOICE LAYOUT (A4 / A5)
   * ============================================================================ */
  return (
    <article
      dir={effectiveDir}
      className={`receipt-sans mx-auto bg-white text-slate-950 border border-slate-200 shadow-sm print:border-0 print:shadow-none ${
        isA5 ? 'w-full max-w-[148mm] p-6 text-xs' : 'w-full max-w-[210mm] p-10 text-sm'
      } space-y-6`}
    >
      {/* Reprint Watermark Banner */}
      {isReprint && (
        <div className="rounded border-2 border-border bg-slate-100 px-4 py-1.5 text-center text-xs font-bold uppercase tracking-widest text-slate-900">
          {lbl(
            `DUPLICATE / AUDITED REPRINT ${copyLabel}`.trim(),
            `نسخة طبق الأصل — إعادة طباعة موثقة ${copyLabel}`.trim()
          )}
        </div>
      )}

      {/* Top Executive Header Band */}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-5">
        <div className="space-y-1">
          {receipt.logoUrl && (
            <div className="pb-1.5">
              <img
                src={receipt.logoUrl}
                alt={receipt.companyName}
                className="max-h-14 max-w-[180px] object-contain"
              />
            </div>
          )}
          <h1 dir="auto" className={`${isA5 ? 'text-xl' : 'text-2xl'} font-extrabold tracking-tight text-slate-950`}>
            {receipt.companyName || receipt.companyLegalName || 'POS STORE'}
          </h1>
          {receipt.companyLegalName && receipt.companyLegalName !== receipt.companyName && (
            <p dir="auto" className="text-xs text-slate-600">
              {receipt.companyLegalName}
            </p>
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-600 pt-1">
            {receipt.companyTaxNumber && (
              <span>
                {lbl('Tax / VAT #', 'الرقم الضريبي')}:{' '}
                <strong className="font-mono-numbers text-slate-900">
                  {receipt.companyTaxNumber}
                </strong>
              </span>
            )}
            {receipt.companyRegistrationNumber && (
              <span>
                {lbl('CR #', 'السجل التجاري')}:{' '}
                <strong className="font-mono-numbers text-slate-900">
                  {receipt.companyRegistrationNumber}
                </strong>
              </span>
            )}
          </div>
          {receipt.receiptHeader && (
            <p dir="auto" className="text-xs text-slate-700 pt-1 font-medium">
              {receipt.receiptHeader}
            </p>
          )}
        </div>

        <div className="text-end space-y-1">
          <div className={`${isA5 ? 'text-lg' : 'text-xl'} font-extrabold uppercase tracking-wide text-slate-950`}>
            {receipt.companyTaxNumber
              ? lbl('TAX INVOICE', 'فاتورة ضريبية')
              : lbl('SALES INVOICE', 'فاتورة مبيعات')}
          </div>
          <div className="font-mono-numbers text-sm font-bold text-slate-900">
            {receipt.receiptNumber}
          </div>
          <div className="font-mono-numbers text-xs text-slate-600">
            {formatPosDateTime(receipt.date, locale)}
          </div>
          {receipt.paymentStatus && (
            <div className="pt-1">
              <span className="inline-block rounded border border-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                {receipt.paymentStatus}
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Seller Branch & Bill-To Customer Cards */}
      <section className="grid grid-cols-2 gap-4 text-xs">
        <div className="rounded border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {lbl('Issuing Branch & Terminal', 'الفرع ونقطة البيع')}
          </div>
          <div dir="auto" className="font-bold text-slate-950">
            {receipt.branchName}
            {receipt.storeName && receipt.storeName !== receipt.branchName
              ? ` · ${receipt.storeName}`
              : ''}
          </div>
          {receipt.branchAddress && (
            <div dir="auto" className="text-slate-600">
              {receipt.branchAddress}
            </div>
          )}
          {(receipt.branchPhone || receipt.companyPhone) && (
            <div className="font-mono-numbers text-slate-700">
              {lbl('Tel', 'هاتف')}: {receipt.branchPhone || receipt.companyPhone}
            </div>
          )}
          <div className="pt-1 flex flex-wrap gap-x-3 text-slate-600">
            {receipt.terminalCode && (
              <span>
                {lbl('Terminal', 'نقطة البيع')}:{' '}
                <strong className="font-mono-numbers text-slate-900">
                  {receipt.terminalCode}
                </strong>
              </span>
            )}
            {showCashier && receipt.cashierName && (
              <span>
                {lbl('Cashier', 'الكاشير')}:{' '}
                <strong dir="auto" className="text-slate-900">
                  {receipt.cashierName}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="rounded border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {lbl('Bill To / Customer', 'بيانات العميل')}
          </div>
          <div dir="auto" className="font-bold text-slate-950">
            {receipt.customerName || lbl('Walk-in Customer', 'عميل نقدي عابر')}
          </div>
          {receipt.customerCode && (
            <div className="font-mono-numbers text-slate-600">
              {lbl('Code', 'الكود')}: {receipt.customerCode}
            </div>
          )}
          {receipt.customerPhone && (
            <div className="font-mono-numbers text-slate-700">
              {lbl('Tel', 'هاتف')}: {receipt.customerPhone}
            </div>
          )}
          {receipt.customerTaxNumber && (
            <div className="font-mono-numbers text-slate-700">
              {lbl('Customer VAT #', 'الرقم الضريبي للعميل')}: {receipt.customerTaxNumber}
            </div>
          )}
        </div>
      </section>

      {/* Line Items Table */}
      <section>
        <table className="print-table w-full border-collapse text-xs">
          <thead>
            <tr className="border-y-2 border-slate-900 bg-slate-100 text-[11px] font-bold uppercase text-slate-800">
              <th className="py-2 px-2 text-start w-8">#</th>
              <th className="py-2 px-2 text-start">{lbl('Item & SKU', 'الصنف والباركود')}</th>
              <th className="py-2 px-2 text-end">{lbl('Qty', 'الكمية')}</th>
              <th className="py-2 px-2 text-end">{lbl('Unit Price', 'سعر الوحدة')}</th>
              <th className="py-2 px-2 text-end">{lbl('Discount', 'الخصم')}</th>
              {showTax && <th className="py-2 px-2 text-end">{lbl('Tax', 'الضريبة')}</th>}
              <th className="py-2 px-2 text-end">{lbl('Line Total', 'الإجمالي')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {receipt.lines.map((l, idx) => (
              <tr key={idx}>
                <td className="py-2 px-2 font-mono-numbers text-muted-foreground">{idx + 1}</td>
                <td className="py-2 px-2">
                  <div dir="auto" className="font-semibold text-slate-950">
                    {l.name}
                  </div>
                  {l.sku && (
                    <div className="font-mono-numbers text-[10.5px] text-muted-foreground">{l.sku}</div>
                  )}
                </td>
                <td className="py-2 px-2 text-end font-mono-numbers">
                  {formatPosQuantity(l.qty)}
                  {l.uom ? ` ${l.uom}` : ''}
                </td>
                <td className="py-2 px-2 text-end font-mono-numbers">{money(l.price)}</td>
                <td className="py-2 px-2 text-end font-mono-numbers text-slate-700">
                  {Number(l.discount || 0) > 0 ? `-${money(l.discount)}` : '—'}
                </td>
                {showTax && (
                  <td className="py-2 px-2 text-end font-mono-numbers text-slate-700">
                    {money(l.tax)}
                  </td>
                )}
                <td className="py-2 px-2 text-end font-mono-numbers font-bold text-slate-950">
                  {money(l.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Bottom Summary & QR Verification Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-12 gap-6 pt-2 border-t border-slate-300 print-break-inside-avoid">
        <div className="sm:col-span-7 flex gap-4 items-start">
          {showQr && (
            <div className="shrink-0 rounded border border-slate-300 bg-white p-2 text-center">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt={`QR ${receipt.receiptNumber}`} className="h-28 w-28" />
              ) : (
                <div className="h-28 w-28 flex items-center justify-center text-xs text-muted-foreground">
                  QR
                </div>
              )}
            </div>
          )}
          <div className="space-y-2 text-xs flex-1">
            <div className="font-bold uppercase tracking-wider text-slate-700 text-[11px]">
              {lbl('Payment Tenders', 'تفاصيل الدفع')}
            </div>
            <div className="space-y-1">
              {receipt.payments.map((p, idx) => (
                <div key={idx} className="flex justify-between border-b border-dotted border-slate-200 pb-0.5">
                  <span>
                    {paymentMethodLabel(p, isAr, bilingual)}
                    {p.reference ? ` (${p.reference})` : ''}
                  </span>
                  <span className="font-mono-numbers font-semibold">{money(p.amount)}</span>
                </div>
              ))}
            </div>
            {receipt.receiptFooter && (
              <p dir="auto" className="text-[11px] text-slate-600 pt-1 leading-relaxed">
                {receipt.receiptFooter}
              </p>
            )}
            {receipt.returnPolicyText &&
              receipt.returnPolicyText.trim() !== (receipt.receiptFooter ?? '').trim() && (
                <p dir="auto" className="text-[10.5px] text-muted-foreground leading-relaxed">
                  {receipt.returnPolicyText}
                </p>
              )}
          </div>
        </div>

        <div className="sm:col-span-5 rounded border border-slate-300 bg-slate-50/60 p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-600">{lbl('Subtotal', 'المجموع الفرعي')}</span>
            <span className="font-mono-numbers font-medium">{money(subtotalNum)}</span>
          </div>
          {discountNum > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">{lbl('Total Discount', 'إجمالي الخصم')}</span>
              <span className="font-mono-numbers font-medium">-{money(discountNum)}</span>
            </div>
          )}
          {showTax && (
            receipt.taxSummary && receipt.taxSummary.length > 0 ? (
              <div className="space-y-1">
                {receipt.taxSummary.map((ts, idx) => (
                  <div key={`${ts.taxCode}-${idx}`} className="flex justify-between text-[11px]">
                    <span className="text-slate-600">
                      {ts.taxName} ({Number(ts.appliedRate).toFixed(2)}%)
                    </span>
                    <span className="font-mono-numbers font-medium">{money(ts.taxAmount)}</span>
                  </div>
                ))}
                <div className="flex justify-between">
                  <span className="text-slate-600">{lbl('Total Tax', 'إجمالي الضريبة')}</span>
                  <span className="font-mono-numbers font-medium">{money(taxNum)}</span>
                </div>
              </div>
            ) : (
              <div className="flex justify-between">
                <span className="text-slate-600">{lbl('Tax (VAT)', 'ضريبة القيمة المضافة')}</span>
                <span className="font-mono-numbers font-medium">{money(taxNum)}</span>
              </div>
            )
          )}
          <div className="flex justify-between items-baseline border-t-2 border-slate-900 pt-2 text-sm font-extrabold">
            <span>{lbl('GRAND TOTAL', 'الإجمالي النهائي')}</span>
            <span className="font-mono-numbers text-base">{money(totalNum)}</span>
          </div>
          <div className="flex justify-between text-slate-700 pt-1">
            <span>{lbl('Amount Paid', 'المدفوع')}</span>
            <span className="font-mono-numbers">{money(paidNum)}</span>
          </div>
          {changeNum > 0 && (
            <div className="flex justify-between font-semibold text-slate-900">
              <span>{lbl('Change Due', 'الباقي للعميل')}</span>
              <span className="font-mono-numbers">{money(changeNum)}</span>
            </div>
          )}
          {balanceNum > 0 && (
            <div className="flex justify-between font-semibold text-rose-700">
              <span>{lbl('Balance Due', 'المتبقي المستحق')}</span>
              <span className="font-mono-numbers">{money(balanceNum)}</span>
            </div>
          )}
        </div>
      </section>

      <footer className="border-t border-slate-200 pt-3 flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
        <span>{lbl('Thank you for your business!', 'شكراً لتعاملكم معنا!')}</span>
        <span className="font-mono-numbers">
          {receipt.companyWebsite || receipt.companyEmail || receipt.receiptNumber}
        </span>
      </footer>
    </article>
  )
}
