import React from 'react'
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
  locale = 'en',
  currencyCode = 'EGP',
  onPrint,
}: RefundReceiptTemplateProps) {
  const isAr = locale === 'ar'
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

  const labels = isAr
    ? {
        title: 'إيصال استرداد نقدي / مرتجع',
        refundNo: 'رقم الاسترداد',
        date: 'التاريخ',
        invoiceNo: 'الفاتورة الأصلية',
        customer: 'العميل',
        branch: 'الفرع',
        type: 'النوع',
        status: 'الحالة',
        item: 'الصنف',
        qty: 'الكمية',
        price: 'السعر',
        total: 'الإجمالي',
        subtotal: 'المجموع الفرعي',
        discount: 'الخصم المسترد',
        clawback: 'استقطاع العرض الترويجي',
        tax: 'الضريبة المستردة',
        netRefund: 'صافي المبلغ المسترد',
        paymentMethods: 'طرق الدفع',
        footer: 'شكراً لتعاملكم معنا — مستند معتمد من النظام',
        print: 'طباعة الإيصال',
      }
    : {
        title: 'Refund Receipt',
        refundNo: 'Refund #',
        date: 'Date',
        invoiceNo: 'Original Invoice',
        customer: 'Customer',
        branch: 'Branch',
        type: 'Type',
        status: 'Status',
        item: 'Item',
        qty: 'Qty',
        price: 'Unit',
        total: 'Total',
        subtotal: 'Subtotal',
        discount: 'Discount Reversal',
        clawback: 'Promotion Clawback',
        tax: 'Tax Refunded',
        netRefund: 'Net Refund Amount',
        paymentMethods: 'Refund Tender(s)',
        footer: 'Thank you for your business — System Verified Receipt',
        print: 'Print Receipt',
      }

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
          {labels.print}
        </Button>
      </div>

      <div className={containerClass}>
        <div className="border-b pb-3 text-center">
          <div className="text-base font-bold">{companyName}</div>
          {(branchName || refund.branchName) && (
            <div className="text-muted-foreground">{branchName ?? refund.branchName}</div>
          )}
          <div className="mt-1 font-semibold uppercase tracking-wide">{labels.title}</div>
        </div>

        <div className="space-y-1 border-b py-3">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{labels.refundNo}:</span>
            <span className="font-semibold">{refund.refundNumber}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{labels.date}:</span>
            <span>{fmtDate(refund.createdAt)}</span>
          </div>
          {(refund.salesInvoiceNumber ?? refund.invoiceNumber) && (
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">{labels.invoiceNo}:</span>
              <span>{refund.salesInvoiceNumber ?? refund.invoiceNumber}</span>
            </div>
          )}
          {refund.customerName && (
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">{labels.customer}:</span>
              <span>{refund.customerName}</span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{labels.type}:</span>
            <span>{refund.refundType}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">{labels.status}:</span>
            <span>{refund.status}</span>
          </div>
        </div>

        <div className="border-b py-3">
          <table className="w-full text-start">
            <thead>
              <tr className="border-b text-[11px] text-muted-foreground">
                <th className="py-1 text-start">{labels.item}</th>
                <th className="py-1 text-end">{labels.qty}</th>
                <th className="py-1 text-end">{labels.price}</th>
                <th className="py-1 text-end">{labels.total}</th>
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
            <span>{labels.subtotal}</span>
            <span>{fmtMoney(refund.subtotal)}</span>
          </div>
          {Number(refund.discountAmount) > 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>{labels.discount}</span>
              <span>-{fmtMoney(refund.discountAmount)}</span>
            </div>
          )}
          {Number(refund.promotionClawbackAmount) > 0 && (
            <div className="flex justify-between text-amber-700">
              <span>{labels.clawback}</span>
              <span>-{fmtMoney(refund.promotionClawbackAmount)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>{labels.tax}</span>
            <span>{fmtMoney(refund.taxAmount)}</span>
          </div>
          <div className="flex justify-between border-t pt-1.5 text-sm font-bold">
            <span>{labels.netRefund}</span>
            <span>{fmtMoney(refund.totalAmount)}</span>
          </div>
        </div>

        {(refund.payments ?? []).length > 0 && (
          <div className="space-y-1 border-b py-2.5">
            <div className="font-semibold text-muted-foreground">{labels.paymentMethods}</div>
            {(refund.payments ?? []).map((p) => (
              <div key={p.id} className="flex justify-between">
                <span>
                  {p.paymentMethod} ({p.status})
                </span>
                <span>{fmtMoney(p.amount)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="pt-3 text-center text-[11px] text-muted-foreground">{labels.footer}</div>
      </div>
    </div>
  )
}
