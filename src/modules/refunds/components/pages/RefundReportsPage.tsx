import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { useRefundReport } from '../../api/useRefunds'
import type { RefundReportQueryInput } from '../../schemas/refund.schema'

const ALL_REPORT_TYPES: Array<NonNullable<RefundReportQueryInput['reportType']>> = [
  'SUMMARY',
  'BY_DATE',
  'BY_BRANCH',
  'BY_TERMINAL',
  'BY_EMPLOYEE',
  'BY_CHANNEL',
  'BY_PAYMENT_METHOD',
  'BY_REASON',
  'REFUND_RATE',
  'BY_PRODUCT_VARIANT',
  'DAMAGED_DEFECTIVE',
  'PENDING_RETURNS',
  'PENDING_APPROVALS',
  'FAILED_PAYMENTS',
  'WITHOUT_PHYSICAL_RETURN',
  'BY_INVOICE',
]

export function RefundReportsPage() {
  const { t, i18n } = useTranslation('refunds')
  const isAr = i18n.language === 'ar'
  const { hasPermission: can } = useAuthorization()

  const canView = can('refunds.reports.view') || can('refunds.view_reports')
  const canExport = can('refunds.reports.export') || can('refunds.export_reports')

  const [reportType, setReportType] =
    useState<NonNullable<RefundReportQueryInput['reportType']>>('BY_BRANCH')
  const [branchId, setBranchId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const { data: report, isLoading, error } = useRefundReport({
    reportType,
    branchId: branchId.trim() || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  })

  if (!canView) {
    return (
      <div className="p-6 text-sm text-destructive">
        {isAr
          ? 'غير مصرح لك بعرض تقارير الاسترداد.'
          : 'You do not have permission (refunds.reports.view) to access refund reports.'}
      </div>
    )
  }

  const handleExportCsv = () => {
    if (!report || !canExport) return
    const headers = report.columns.map((c) => `"${c.label.replace(/"/g, '""')}"`).join(',')
    const lines = report.rows.map((row) =>
      report.columns
        .map((c) => `"${String(row[c.key] ?? '').replace(/"/g, '""')}"`)
        .join(','),
    )
    const csv = [headers, ...lines].join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `refund-report-${report.reportType.toLowerCase()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6 p-6" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link to="/refunds">
              <ArrowLeft className="h-4 w-4 me-1.5" />
              {t('nav.dashboard', 'Dashboard')}
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {t('reports.title', 'Refund Operational & Financial Reports')}
            </h1>
            <p className="text-xs text-muted-foreground">
              {isAr
                ? 'تقارير مطابقة لمعاملات الدفع المسوية ومقيدة بصلاحيات الفروع'
                : 'Reconciled against settled Customer Refund ledger transactions & scoped to authorized branches'}
            </p>
          </div>
        </div>
        {canExport && report && (
          <div className="flex items-center gap-2 print:hidden">
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4 me-1.5" />
              {isAr ? 'طباعة' : 'Print'}
            </Button>
            <Button size="sm" onClick={handleExportCsv}>
              <Download className="h-4 w-4 me-1.5" />
              {t('actions.exportCsv', 'Export CSV')}
            </Button>
          </div>
        )}
      </div>

      <Card className="print:hidden">
        <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <Label className="text-xs">{isAr ? 'نوع التقرير' : 'Report Type'}</Label>
            <select
              value={reportType}
              onChange={(e) =>
                setReportType(e.target.value as NonNullable<RefundReportQueryInput['reportType']>)
              }
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              {ALL_REPORT_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {t(`reports.${rt}`, rt)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label className="text-xs">{isAr ? 'الفرع (اختياري)' : 'Branch ID'}</Label>
            <Input
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              placeholder={isAr ? 'كل الفروع المصرح بها' : 'All authorized'}
            />
          </div>
          <div>
            <Label className="text-xs">{isAr ? 'من تاريخ' : 'Date From'}</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">{isAr ? 'إلى تاريخ' : 'Date To'}</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {isLoading && (
        <div className="py-10 text-center text-sm text-muted-foreground">
          {isAr ? 'جاري إنشاء التقرير...' : 'Generating report...'}
        </div>
      )}

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error instanceof Error ? error.message : 'Report generation failed'}
        </div>
      )}

      {report && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">
              {t(`reports.${report.reportType}`, report.reportType)} ({report.totals.rowCount})
            </CardTitle>
            <div className="text-xs font-mono text-muted-foreground">
              {isAr ? 'المطلوب:' : 'Requested:'} {Number(report.totals.requestedAmount).toFixed(2)} |{' '}
              {isAr ? 'المسوى:' : 'Settled:'} {Number(report.totals.settledAmount).toFixed(2)}
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {report.columns.map((col) => (
                    <TableHead key={col.key}>{col.label}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={Math.max(1, report.columns.length)}
                      className="text-center py-8 text-sm text-muted-foreground"
                    >
                      {isAr ? 'لا توجد بيانات مطابقة' : 'No matching records'}
                    </TableCell>
                  </TableRow>
                ) : (
                  report.rows.map((row, idx) => (
                    <TableRow key={String(row.key ?? idx)}>
                      {report.columns.map((col) => (
                        <TableCell key={col.key} className="text-xs font-mono">
                          {String(row[col.key] ?? '—')}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
