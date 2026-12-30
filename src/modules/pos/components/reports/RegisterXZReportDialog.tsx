/**
 * Register X-Report (Mid-Shift) & Z-Report (End-of-Shift Closure) Dialog + Portal Printer
 * Supports Thermal 80mm Roll Slip and Formal A4 Reconciliation Sheet without modal bleed.
 */

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer, ReceiptText, Lock, Activity } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { getPosRegisterXZReportServerFn } from '../../api/pos-reports.api'
import type { PosRegisterXZReportDto } from '../../types/pos.types'
import { formatPosDateTime, formatPosMoney } from '../../utils/pos-format'
import { printPortalElement } from '../../utils/pos-print'

export interface RegisterXZReportDialogProps {
  registerSessionId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

function getOrCreatePrintPortal(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  let portal = document.getElementById('pos-print-portal')
  if (!portal) {
    portal = document.createElement('div')
    portal.id = 'pos-print-portal'
    portal.className = 'hidden print:block'
    document.body.appendChild(portal)
  }
  return portal
}

const XZReportSlip: React.FC<{
  data: PosRegisterXZReportDto
  format: 'THERMAL_80MM' | 'A4'
}> = ({ data, format }) => {
  const { language, isRtl } = useLanguage()
  const isAr = language === 'ar' || isRtl
  const locale = isAr ? 'ar-EG' : 'en-US'
  const money = (v: number | null | undefined, signed = false) =>
    v === null || v === undefined
      ? '—'
      : formatPosMoney(v, data.currency, { signed, locale: 'en-US' })

  const isX = data.reportKind === 'X_REPORT'
  const isThermal = format === 'THERMAL_80MM'

  return (
    <article
      dir={isAr ? 'rtl' : 'ltr'}
      className={`receipt-sans mx-auto bg-white text-slate-950 border border-slate-200 shadow-sm print:border-0 print:shadow-none ${
        isThermal ? 'w-[80mm] max-w-[308px] p-4 text-[11.5px]' : 'w-full max-w-[210mm] p-8 text-xs'
      } space-y-4`}
    >
      {/* Header */}
      <header className="text-center border-b-2 border-slate-900 pb-3 space-y-1">
        <div className="font-extrabold uppercase text-base tracking-tight">{data.companyName}</div>
        <div className="text-xs text-slate-700 font-medium">
          {data.branchName} · {data.storeName}
        </div>
        {data.companyTaxNumber && (
          <div className="font-mono-numbers text-[10px] text-slate-600">
            {isAr ? 'الرقم الضريبي' : 'Tax #'}: {data.companyTaxNumber}
          </div>
        )}
        <div className="pt-1">
          <span className="inline-block border-2 border-slate-900 px-3 py-0.5 font-extrabold uppercase tracking-widest text-xs">
            {isX
              ? isAr
                ? 'تقرير X — جرد منتصف الوردية'
                : 'X-REPORT (MID-SHIFT)'
              : isAr
                ? 'تقرير Z — إقفال الوردية'
                : 'Z-REPORT (END OF SHIFT)'}
          </span>
        </div>
      </header>

      {/* Session Metadata */}
      <section className="border-b border-dashed border-slate-400 pb-2.5 space-y-1 text-[11px]">
        <div className="flex justify-between gap-2">
          <span className="text-slate-600">{isAr ? 'رقم الجلسة' : 'Session #'}:</span>
          <span className="font-mono-numbers font-bold">#{data.registerSessionId}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-600">{isAr ? 'الخزينة' : 'Register'}:</span>
          <span className="font-mono-numbers font-semibold">
            {data.registerCode} — {data.registerName}
          </span>
        </div>
        {data.terminalCode && (
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">{isAr ? 'نقطة البيع' : 'Terminal'}:</span>
            <span className="font-mono-numbers">{data.terminalCode}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span className="text-slate-600">{isAr ? 'الحالة' : 'Status'}:</span>
          <span className="font-mono-numbers font-semibold">{data.status}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-600">{isAr ? 'فتح بواسطة' : 'Opened By'}:</span>
          <span>
            {data.openedByName} ({formatPosDateTime(data.openedAt, locale)})
          </span>
        </div>
        {data.closedByName && (
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">{isAr ? 'إغلاق بواسطة' : 'Closed By'}:</span>
            <span>
              {data.closedByName} ({formatPosDateTime(data.closedAt, locale)})
            </span>
          </div>
        )}
      </section>

      {/* Sales & Returns Summary */}
      <section className="border-b border-dashed border-slate-400 pb-2.5 space-y-1">
        <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
          {isAr ? 'ملخص المبيعات والمرتجعات' : 'Sales & Returns Summary'}
        </div>
        <div className="flex justify-between">
          <span>{isAr ? 'عدد الفواتير' : 'Posted Invoices'}:</span>
          <span className="font-mono-numbers font-semibold">{data.salesSummary.invoiceCount}</span>
        </div>
        <div className="flex justify-between">
          <span>{isAr ? 'الفواتير الملغاة' : 'Voids / Cancelled'}:</span>
          <span className="font-mono-numbers">{data.salesSummary.voidsCount}</span>
        </div>
        <div className="flex justify-between">
          <span>{isAr ? 'إجمالي المبيعات' : 'Gross Sales'}:</span>
          <span className="font-mono-numbers">{money(data.salesSummary.grossSales)}</span>
        </div>
        <div className="flex justify-between">
          <span>{isAr ? 'الخصومات' : 'Discounts'}:</span>
          <span className="font-mono-numbers">-{money(data.salesSummary.discountTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>{isAr ? 'الضريبة' : 'Tax (VAT)'}:</span>
          <span className="font-mono-numbers">{money(data.salesSummary.taxTotal)}</span>
        </div>
        <div className="flex justify-between font-semibold">
          <span>{isAr ? 'إجمالي الفواتير' : 'Total Billed'}:</span>
          <span className="font-mono-numbers">{money(data.salesSummary.totalBilled)}</span>
        </div>
        <div className="flex justify-between text-rose-700">
          <span>
            {isAr ? 'المرتجعات' : 'Returns'} ({data.salesSummary.returnsCount}):
          </span>
          <span className="font-mono-numbers">-{money(data.salesSummary.returnsTotal)}</span>
        </div>
        <div className="flex justify-between border-t border-slate-900 pt-1 font-extrabold text-sm">
          <span>{isAr ? 'صافي الإيراد' : 'NET REVENUE'}:</span>
          <span className="font-mono-numbers">{money(data.salesSummary.netRevenue)}</span>
        </div>
      </section>

      {/* Payment Tenders Breakdown */}
      <section className="border-b border-dashed border-slate-400 pb-2.5 space-y-1">
        <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
          {isAr ? 'تحصيل طرق الدفع' : 'Payment Tender Breakdown'}
        </div>
        {data.tenders.length === 0 ? (
          <div className="text-muted-foreground text-[11px]">
            {isAr ? 'لا توجد مدفوعات مسجلة' : 'No tender transactions recorded.'}
          </div>
        ) : (
          data.tenders.map((t) => (
            <div key={t.paymentMethod} className="flex justify-between">
              <span>
                {(isAr
                  ? t.paymentMethodNameAr || t.paymentMethodName || t.paymentMethod
                  : t.paymentMethodName || t.paymentMethodNameAr || t.paymentMethod)}{' '}
                ({t.count})
              </span>
              <span className="font-mono-numbers font-semibold">{money(t.amount)}</span>
            </div>
          ))
        )}
      </section>

      {/* Cash Drawer Reconciliation */}
      <section className="border-b border-dashed border-slate-400 pb-2.5 space-y-1">
        <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
          {isAr ? 'مطابقة درج النقدية' : 'Cash Drawer Reconciliation'}
        </div>
        <div className="flex justify-between">
          <span>{isAr ? 'رصيد الافتتاح' : 'Opening Float'}:</span>
          <span className="font-mono-numbers">{money(data.drawerReconciliation.openingBalance)}</span>
        </div>
        <div className="flex justify-between">
          <span>{isAr ? 'مبيعات نقدية' : '(+) Cash Sales'}:</span>
          <span className="font-mono-numbers">{money(data.drawerReconciliation.cashSalesTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>{isAr ? 'إيداع نقدي' : '(+) Cash In'}:</span>
          <span className="font-mono-numbers">{money(data.drawerReconciliation.cashInTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>{isAr ? 'سحب نقدي' : '(-) Cash Out'}:</span>
          <span className="font-mono-numbers">-{money(data.drawerReconciliation.cashOutTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>{isAr ? 'مرتجعات نقدية' : '(-) Cash Refunds'}:</span>
          <span className="font-mono-numbers">-{money(data.drawerReconciliation.cashRefundsTotal)}</span>
        </div>
        {data.drawerReconciliation.adjustmentTotal !== 0 && (
          <div className="flex justify-between">
            <span>{isAr ? 'تسويات' : 'Adjustments'}:</span>
            <span className="font-mono-numbers">
              {money(data.drawerReconciliation.adjustmentTotal, true)}
            </span>
          </div>
        )}
        <div className="flex justify-between border-t border-slate-400 pt-1 font-bold">
          <span>{isAr ? 'النقدية المتوقعة' : 'Expected Drawer Cash'}:</span>
          <span className="font-mono-numbers">
            {data.blindCountMasked
              ? isAr
                ? 'مخفي (عد أعمى)'
                : 'MASKED (BLIND)'
              : money(data.drawerReconciliation.expectedCash)}
          </span>
        </div>
        {data.drawerReconciliation.actualCash !== null && (
          <>
            <div className="flex justify-between font-bold">
              <span>{isAr ? 'النقدية الفعلية' : 'Actual Counted Cash'}:</span>
              <span className="font-mono-numbers">{money(data.drawerReconciliation.actualCash)}</span>
            </div>
            <div className="flex justify-between font-extrabold text-sm border-t border-slate-900 pt-1">
              <span>{isAr ? 'الفرق (زيادة / عجز)' : 'Cash Variance'}:</span>
              <span className="font-mono-numbers">
                {money(data.drawerReconciliation.cashVariance, true)}
              </span>
            </div>
          </>
        )}
        {data.drawerReconciliation.closingNotes && (
          <div dir="auto" className="text-[10.5px] text-slate-600 pt-1">
            {isAr ? 'ملاحظات' : 'Notes'}: {data.drawerReconciliation.closingNotes}
          </div>
        )}
      </section>

      {/* Cash Movements Log (if any) */}
      {data.cashMovements.length > 0 && (
        <section className="border-b border-dashed border-slate-400 pb-2.5 space-y-1">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-700">
            {isAr ? 'حركات الدرج النقدية' : 'Cash Drawer Movements'} ({data.cashMovements.length})
          </div>
          {data.cashMovements.map((m) => (
            <div key={m.id} className="flex justify-between text-[10.5px]">
              <span className="truncate pe-2">
                {m.movementType}
                {m.reason ? ` · ${m.reason}` : ''}
              </span>
              <span className="font-mono-numbers shrink-0">{money(m.amount)}</span>
            </div>
          ))}
        </section>
      )}

      {/* Signatures */}
      <footer className="pt-2 space-y-4 text-[10.5px] text-slate-600 print-break-inside-avoid">
        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="space-y-4">
            <div>{isAr ? 'توقيع الكاشير' : 'Cashier Signature'}</div>
            <div className="border-b border-slate-400" />
          </div>
          <div className="space-y-4">
            <div>{isAr ? 'توقيع المشرف' : 'Supervisor Signature'}</div>
            <div className="border-b border-slate-400" />
          </div>
        </div>
        <div className="text-center font-mono-numbers text-[9.5px] text-muted-foreground pt-1">
          {isAr ? 'طُبع في' : 'Generated'}: {formatPosDateTime(data.generatedAt, locale)}
        </div>
      </footer>
    </article>
  )
}

export const RegisterXZReportDialog: React.FC<RegisterXZReportDialogProps> = ({
  registerSessionId,
  open,
  onOpenChange,
}) => {
  const { t } = useTranslation('pos')
  const [format, setFormat] = useState<'THERMAL_80MM' | 'A4'>('THERMAL_80MM')
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null)

  useEffect(() => {
    setPortalEl(getOrCreatePrintPortal())
  }, [])

  const { data, isLoading, error } = useQuery({
    queryKey: ['pos-register-xz-report', registerSessionId],
    enabled: open && Boolean(registerSessionId),
    queryFn: () =>
      getPosRegisterXZReportServerFn({
        data: { registerSessionId: registerSessionId! },
      }),
  })

  const handlePrint = () => {
    if (!data) return
    printPortalElement(
      format,
      `${data.reportKind}-Session-${data.registerSessionId}-${data.registerCode}`
    )
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[92dvh] overflow-y-auto print:hidden">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-3 pe-6">
              <div>
                <DialogTitle className="flex items-center gap-2">
                  {data?.reportKind === 'X_REPORT' ? (
                    <Activity className="h-5 w-5 text-emerald-500" />
                  ) : (
                    <Lock className="h-5 w-5 text-amber-500" />
                  )}
                  {data?.reportKind === 'X_REPORT'
                    ? t('xzReport.xReportTitle', 'Register X-Report (Mid-Shift Reading)')
                    : t('xzReport.zReportTitle', 'Register Z-Report (End-of-Shift Closure)')}
                </DialogTitle>
                <DialogDescription>
                  {t(
                    'xzReport.subtitle',
                    'Thermal 80mm slip or formal A4 drawer reconciliation printout without web chrome.'
                  )}
                </DialogDescription>
              </div>
              {data && (
                <Badge variant={data.reportKind === 'X_REPORT' ? 'default' : 'secondary'}>
                  {data.reportKind} · #{data.registerSessionId}
                </Badge>
              )}
            </div>
          </DialogHeader>

          <div className="flex flex-wrap items-center justify-between gap-2 border-y py-2.5">
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={format === 'THERMAL_80MM' ? 'default' : 'outline'}
                onClick={() => setFormat('THERMAL_80MM')}
              >
                <ReceiptText className="h-3.5 w-3.5 me-1.5" />
                {t('xzReport.thermal80mm', '80mm Thermal Slip')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={format === 'A4' ? 'default' : 'outline'}
                onClick={() => setFormat('A4')}
              >
                {t('xzReport.a4Sheet', 'A4 Formal Sheet')}
              </Button>
            </div>
            <Button type="button" size="sm" disabled={!data} onClick={handlePrint}>
              <Printer className="h-4 w-4 me-1.5" />
              {t('xzReport.printSlip', 'Print / Save PDF')}
            </Button>
          </div>

          <div className="rounded-lg bg-muted p-4 overflow-x-auto">
            {isLoading && (
              <div className="py-10 text-center text-sm text-muted-foreground">
                {t('existingAudit.xzReport.loading')}
              </div>
            )}
            {error && (
              <div className="py-8 text-center text-sm text-destructive">
                {error instanceof Error ? error.message : t('existingAudit.xzReport.loadFailed')}
              </div>
            )}
            {data && <XZReportSlip data={data} format={format} />}
          </div>
        </DialogContent>
      </Dialog>

      {/* Isolated Print Portal so modal backdrop never bleeds into printouts */}
      {open &&
        data &&
        portalEl &&
        createPortal(<XZReportSlip data={data} format={format} />, portalEl)}
    </>
  )
}
