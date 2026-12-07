import React from 'react'
import { useTranslation } from 'react-i18next'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { RefundRequestDTO } from '../../types/refund.types'

export interface RefundReceiptTemplateProps {
  refund: RefundRequestDTO
  companyName?: string
  branchName?: string
  variant?: 'thermal' | 'a4'
  locale?: 'en' | 'ar'
  currencyCode?: string
  onPrint?: () => void
}

export function RefundReceiptTemplate({
  refund,
  companyName = 'Store ERP',
  branchName,
  variant = 'thermal',
  locale,
  currencyCode = 'EGP',
  onPrint,
}: RefundReceiptTemplateProps) {
  const { t: activeT, i18n } = useTranslation('refunds')
  const effectiveLocale = locale ?? (i18n.language?.startsWith('ar') ? 'ar' : 'en')
  const isAr = effectiveLocale === 'ar'
  const t = locale ? i18n.getFixedT(locale, 'refunds') : activeT

  const fmtMoney = (val: string | number) => {
    try {
      return new Intl.NumberFormat(isAr ? 'ar-EG' : 'en-US', {
        style: 'currency',
        currency: currencyCode,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Number(val))
    } catch {
      return Number(val).toFixed(2)
    }
  }

  const fmtDate = (iso: string) =>
    new Intl.DateTimeFormat(isAr ? 'ar-EG' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))

  const containerClass =
    variant === 'thermal'
      ? 'mx-auto w-full max-w-[320px] rounded border bg-white p-4 font-mono text-xs text-slate-900 shadow-sm print:border-0 print:shadow-none'
      : 'mx-auto w-full max-w-2xl rounded-lg border bg-white p-8 text-sm text-slate-900 shadow-sm print:border-0 print:shadow-none'

  return (
    <div className="space-y-3" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex justify-end print:hidden">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            if (onPrint) onPrint()
            else if (typeof window !== 'undefined') window.print()
          }}
        >
          <Printer className="me-1.5 h-3.5 w-3.5" />
          {t('receipt.print', 'Print Receipt')}
        </Button>
      </div>

      <div className={containerClass}>
        <div className="border-b pb-3 text-center">
          <div className="text-base font-bold">{companyName}</div>
          {(branchName || refund.branchName) && (
            <div className="text-muted-foreground">{branchName ?? refund.branchName}</div>
          )}
          <div className="mt-1 font-semibold uppercase tracking-wide">
            {t('receipt.title', 'CREDIT NOTE / REFUND RECEIPT')}
          </div>
        </div>

        <div className="space-y-1 border-b py-3">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{t('receipt.refundNo', 'Refund No')}:</span>
            <span className="font-semibold">{refund.refundNumber}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{t('receipt.date', 'Date')}:</span>
            <span>{fmtDate(refund.createdAt)}</span>
          </div>
          {(refund.salesInvoiceNumber ?? refund.invoiceNumber) && (
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">
                {t('receipt.originalInvoice', 'Original Invoice')}:
              </span>
              <span>{refund.salesInvoiceNumber ?? refund.invoiceNumber}</span>
            </div>
          )}
          {refund.customerName && (
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">{t('receipt.customer', 'Customer')}:</span>
              <span>{refund.customerName}</span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{t('receipt.type', 'Type')}:</span>
            <span>{t(`types.${refund.refundType}`, refund.refundType)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{t('receipt.status', 'Status')}:</span>
            <span>{t(`statuses.${refund.status}`, refund.status)}</span>
          </div>
        </div>

        <div className="border-b py-3">
          <table className="w-full text-start">
            <thead>
              <tr className="border-b text-[11px] text-muted-foreground">
                <th className="py-1 text-start">{t('receipt.item', 'Item')}</th>
                <th className="py-1 text-end">{t('receipt.qty', 'Qty')}</th>
                <th className="py-1 text-end">{t('receipt.price', 'Price')}</th>
                <th className="py-1 text-end">{t('receipt.total', 'Total')}</th>
              </tr>
            </thead>
            <tbody>
              {refund.items.map((item) => (
                <tr key={item.id} className="border-b border-dashed last:border-0">
                  <td className="py-1.5 pe-2">
                    <div className="font-medium">
                      {item.productName ?? item.sku ?? item.productId}
                    </div>
                    {item.sku && (
                      <div className="text-[10px] text-muted-foreground">{item.sku}</div>
                    )}
                  </td>
                  <td className="py-1.5 text-end">{Number(item.quantity).toFixed(2)}</td>
                  <td className="py-1.5 text-end">{fmtMoney(item.unitPrice)}</td>
                  <td className="py-1.5 text-end font-medium">{fmtMoney(item.refundAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-1 border-b py-3">
          <div className="flex justify-between">
            <span>{t('receipt.subtotal', 'Subtotal')}</span>
            <span>{fmtMoney(refund.subtotal)}</span>
          </div>
          {Number(refund.discountAmount) > 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>{t('receipt.discount', 'Discount Reversal')}</span>
              <span>-{fmtMoney(refund.discountAmount)}</span>
            </div>
          )}
          {Number(refund.promotionClawbackAmount) > 0 && (
            <div className="flex justify-between text-amber-700">
              <span>{t('receipt.clawback', 'Promotion Clawback')}</span>
              <span>-{fmtMoney(refund.promotionClawbackAmount)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>{t('receipt.tax', 'Tax Refunded')}</span>
            <span>{fmtMoney(refund.taxAmount)}</span>
          </div>
          <div className="flex justify-between border-t pt-1.5 text-sm font-bold">
            <span>{t('receipt.netRefund', 'Net Refund Amount')}</span>
            <span>{fmtMoney(refund.totalAmount)}</span>
          </div>
        </div>

        {(refund.payments ?? []).length > 0 && (
          <div className="space-y-1 border-b py-2.5">
            <div className="font-semibold text-muted-foreground">
              {t('receipt.paymentMethods', 'Refund Payment Details')}
            </div>
            {(refund.payments ?? []).map((p) => (
              <div key={p.id} className="flex justify-between">
                <span>
                  {t(`paymentMethods.${p.paymentMethod}`, p.paymentMethod)} (
                  {t(`paymentStatuses.${p.status}`, p.status)})
                </span>
                <span>{fmtMoney(p.amount)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="pt-3 text-center text-[11px] text-muted-foreground">
          {t('receipt.footerNote', 'Thank you. Please retain this refund receipt for your records.')}
        </div>
      </div>
    </div>
  )
}
