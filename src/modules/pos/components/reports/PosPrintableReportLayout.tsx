/**
 * Branded Printable Layout Wrapper for POS Operational & Financial Reports
 * Hides web chrome in print, renders official company/branch header, active filters,
 * KPI strip, and audit signature footer.
 */

import React from 'react'
import { useLanguage } from '@/lib/i18n/useLanguage'
import type { PosReportHeaderContext } from '../../types/pos.types'
import { formatPosDateTime } from '../../utils/pos-format'

export interface PosPrintableReportLayoutProps {
  reportTitle: string
  reportSubtitle?: string
  reportContext?: PosReportHeaderContext
  filtersSummary?: Array<{ label: string; value: string }>
  showSignatures?: boolean
  children: React.ReactNode
}

export const PosPrintableReportLayout: React.FC<PosPrintableReportLayoutProps> = ({
  reportTitle,
  reportSubtitle,
  reportContext,
  filtersSummary = [],
  showSignatures = true,
  children,
}) => {
  const { language, isRtl } = useLanguage()
  const isAr = language === 'ar' || isRtl
  const locale = isAr ? 'ar-EG' : 'en-US'

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="receipt-sans space-y-6 print:space-y-4 print:bg-white print:text-slate-950 print:p-6"
    >
      {/* Print-Only Branded Header */}
      <header className="hidden print:block border-b-2 border-slate-900 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-lg font-extrabold uppercase tracking-tight text-slate-950">
              {reportContext?.companyName || 'POS Operations'}
            </div>
            {reportContext?.companyTaxNumber && (
              <div className="text-xs text-slate-600">
                {isAr ? 'الرقم الضريبي' : 'Tax / VAT #'}:{' '}
                <span className="font-mono-numbers font-semibold">
                  {reportContext.companyTaxNumber}
                </span>
              </div>
            )}
            {reportContext?.branchName && (
              <div className="text-xs font-medium text-slate-700">
                {isAr ? 'الفرع' : 'Branch'}: {reportContext.branchName}
              </div>
            )}
          </div>
          <div className="text-end space-y-0.5">
            <h2 className="text-base font-bold text-slate-950">{reportTitle}</h2>
            {reportSubtitle && <p className="text-xs text-slate-600">{reportSubtitle}</p>}
            <p className="font-mono-numbers text-[11px] text-muted-foreground">
              {isAr ? 'تاريخ الإصدار' : 'Generated'}:{' '}
              {formatPosDateTime(reportContext?.generatedAt ?? new Date().toISOString(), locale)}
            </p>
          </div>
        </div>

        {filtersSummary.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 pt-2 border-t border-slate-200 text-[11px]">
            {filtersSummary.map((f, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-0.5"
              >
                <span className="text-muted-foreground">{f.label}:</span>
                <strong className="text-slate-900">{f.value}</strong>
              </span>
            ))}
          </div>
        )}
      </header>

      {children}

      {/* Print-Only Audit Signature Footer */}
      {showSignatures && (
        <footer className="hidden print:block pt-6 mt-6 border-t border-slate-300 print-break-inside-avoid">
          <div className="grid grid-cols-3 gap-6 text-xs text-slate-700">
            <div className="space-y-6">
              <div className="font-semibold">{isAr ? 'إعداد' : 'Prepared By'}</div>
              <div className="border-b border-slate-400" />
            </div>
            <div className="space-y-6">
              <div className="font-semibold">{isAr ? 'مراجعة / اعتماد' : 'Reviewed / Approved By'}</div>
              <div className="border-b border-slate-400" />
            </div>
            <div className="space-y-6">
              <div className="font-semibold">{isAr ? 'التاريخ والختم' : 'Date & Stamp'}</div>
              <div className="border-b border-slate-400" />
            </div>
          </div>
        </footer>
      )}
    </div>
  )
}
