import React, { useCallback, useDeferredValue, useMemo, useState, useTransition } from 'react'
import {
  keepPreviousData,
  useIsFetching,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  AlertTriangle,
  BarChart3,
  CreditCard,
  Download,
  Package,
  Printer,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  exportPosReportCsvServerFn,
  getPosCashVarianceReportServerFn,
  getPosPaymentMixReportServerFn,
  getPosProductSalesReportServerFn,
  getPosReportFilterOptionsServerFn,
  getPosTerminalSalesReportServerFn,
} from '../../api/pos-reports.api'
import type { PosCashVarianceReportRow } from '../../services/pos-reports.service'
import type {
  PosCurrencyInfo,
  PosDailySalesReportRow,
  PosPaymentMixReportRow,
  PosProductSalesReportRow,
} from '../../types/pos.types'
import { formatPosMoney, formatPosQuantity } from '../../utils/pos-format'
import { printWithPageSize } from '../../utils/pos-print'
import { PosPrintableReportLayout } from '../reports/PosPrintableReportLayout'
import { RegisterXZReportDialog } from '../reports/RegisterXZReportDialog'

type PosReportTab = 'DAILY_SALES' | 'CASH_VARIANCE' | 'PRODUCT_SALES' | 'PAYMENT_MIX'

interface ReportFilterInput {
  branchId?: string
  terminalId?: string
  fromDate?: string
  toDate?: string
}

interface FilterSummaryEntry {
  label: string
  value: string
}

const DEFAULT_CURRENCY: PosCurrencyInfo = { code: 'USD', symbol: '$', decimalPlaces: 2 }
const EMPTY_SALES_ROWS: PosDailySalesReportRow[] = []
const EMPTY_VARIANCE_ROWS: PosCashVarianceReportRow[] = []
const EMPTY_PRODUCT_ROWS: PosProductSalesReportRow[] = []
const EMPTY_MIX_ROWS: PosPaymentMixReportRow[] = []

const REPORT_QUERY_PREFIX: Record<PosReportTab, string> = {
  DAILY_SALES: 'pos-terminal-sales-report',
  CASH_VARIANCE: 'pos-cash-variance-report',
  PRODUCT_SALES: 'pos-product-sales-report',
  PAYMENT_MIX: 'pos-payment-mix-report',
}

function triggerCsvDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function ReportErrorNotice({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => void
}) {
  const { t } = useTranslation('pos')
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive print:hidden">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>
          {error instanceof Error
            ? error.message
            : t('errorBoundary.defaultMessage', 'Failed to load report data.')}
        </span>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        <RotateCcw className="me-1.5 h-3.5 w-3.5" />
        {t('errorBoundary.retry', 'Retry')}
      </Button>
    </div>
  )
}

interface DailySalesReportSectionProps {
  filterInput: ReportFilterInput
  filtersSummary: FilterSummaryEntry[]
  reportTitle: string
  isAr: boolean
}

const DailySalesReportSection = React.memo(function DailySalesReportSection({
  filterInput,
  filtersSummary,
  reportTitle,
  isAr,
}: DailySalesReportSectionProps) {
  const { t } = useTranslation('pos')

  const { data, isFetching, isPlaceholderData, isError, error, refetch } = useQuery({
    queryKey: [REPORT_QUERY_PREFIX.DAILY_SALES, filterInput],
    queryFn: () => getPosTerminalSalesReportServerFn({ data: filterInput }),
    placeholderData: keepPreviousData,
  })

  const { code: currencyCode, symbol: currencySymbol, decimalPlaces: currencyDecimals } =
    data?.currency ?? DEFAULT_CURRENCY
  const money = useCallback(
    (val: number | null | undefined, signed = false) =>
      formatPosMoney(
        val,
        { code: currencyCode, symbol: currencySymbol, decimalPlaces: currencyDecimals },
        { signed, locale: isAr ? 'ar-EG' : 'en-US' },
      ),
    [currencyCode, currencySymbol, currencyDecimals, isAr],
  )

  const columns = useMemo<ColumnDef<PosDailySalesReportRow>[]>(
    () => [
      { accessorKey: 'date', header: t('reports.colDate', 'Date') },
      {
        accessorKey: 'terminalCode',
        header: t('reports.colTerminal', 'Terminal'),
        cell: ({ row }) => (
          <div>
            <div className="font-mono-numbers text-xs font-semibold">
              {row.original.terminalCode}
            </div>
            <div className="text-xs text-muted-foreground print:text-slate-600">
              {row.original.terminalName}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'invoiceCount',
        header: () => <div className="text-end">{t('reports.colInvoices', 'Inv.')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{row.original.invoiceCount}</div>
        ),
      },
      {
        accessorKey: 'grossSales',
        header: () => <div className="text-end">{t('reports.colGross', 'Gross')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.grossSales)}</div>
        ),
      },
      {
        accessorKey: 'discountTotal',
        header: () => <div className="text-end">{t('reports.colDiscounts', 'Disc.')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.discountTotal)}</div>
        ),
      },
      {
        accessorKey: 'taxTotal',
        header: () => <div className="text-end">{t('reports.colTax', 'Tax')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.taxTotal)}</div>
        ),
      },
      {
        accessorKey: 'netSales',
        header: () => <div className="text-end">{t('reports.colBilled', 'Billed')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers font-medium">
            {money(row.original.netSales)}
          </div>
        ),
      },
      {
        accessorKey: 'returnsTotal',
        header: () => <div className="text-end">{t('reports.colReturns', 'Returns')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers text-destructive print:text-rose-700">
            {money(row.original.returnsTotal)}
          </div>
        ),
      },
      {
        accessorKey: 'netRevenue',
        header: () => <div className="text-end">{t('reports.colNetRevenue', 'Net Revenue')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers font-bold">
            {money(row.original.netRevenue ?? row.original.netSales - row.original.returnsTotal)}
          </div>
        ),
      },
      {
        accessorKey: 'cashTotal',
        header: () => <div className="text-end">{t('reports.colCash', 'Cash')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.cashTotal)}</div>
        ),
      },
      {
        accessorKey: 'cardTotal',
        header: () => <div className="text-end">{t('reports.colCard', 'Card')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.cardTotal)}</div>
        ),
      },
      {
        accessorKey: 'otherPaymentsTotal',
        header: () => <div className="text-end">{t('reports.colOtherTenders', 'Other')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">
            {money(row.original.otherPaymentsTotal)}
          </div>
        ),
      },
    ],
    [money, t],
  )

  const table = useReactTable({
    data: data?.rows ?? EMPTY_SALES_ROWS,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <PosPrintableReportLayout
      reportTitle={reportTitle}
      reportContext={data?.reportContext}
      filtersSummary={filtersSummary}
    >
      <div
        className={`space-y-4 transition-opacity ${
          isPlaceholderData || isFetching ? 'opacity-65' : 'opacity-100'
        }`}
      >
        {isError && <ReportErrorNotice error={error} onRetry={() => void refetch()} />}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 print-break-inside-avoid">
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiGrossSales')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {money(data?.totals.grossSales)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiDiscounts')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {money(data?.totals.discountTotal)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiTaxVat')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {money(data?.totals.taxTotal)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiTotalBilled')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {money(data?.totals.netSales)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiReturns')}
              </div>
              <div className="font-mono-numbers text-lg font-bold text-destructive print:text-rose-700">
                {money(data?.totals.returnsTotal)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiNetRevenue')}
              </div>
              <div className="font-mono-numbers text-lg font-extrabold text-primary print:text-slate-950">
                {money(data?.totals.netRevenue)}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="print:border-0 print:shadow-none">
          <CardHeader className="print:hidden">
            <CardTitle className="text-base">{reportTitle}</CardTitle>
            <CardDescription>
              {t('existingAudit.reports.dailySalesDesc', {
                netRevenue: money(data?.totals.netRevenue),
                count: data?.totals.invoiceCount ?? 0,
                avgTicket: money(data?.totals.averageTicket),
              })}
            </CardDescription>
          </CardHeader>
          <CardContent className="print:p-0">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((h) => (
                      <TableHead key={h.id}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="text-center text-muted-foreground">
                      {t('existingAudit.reports.emptySales')}
                    </TableCell>
                  </TableRow>
                ) : (
                  table.getRowModel().rows.map((r) => (
                    <TableRow key={r.id}>
                      {r.getVisibleCells().map((c) => (
                        <TableCell key={c.id}>
                          {flexRender(c.column.columnDef.cell, c.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
              {data && data.rows.length > 0 && (
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={2} className="font-bold">
                      {t('existingAudit.reports.totalRows', { count: data.rows.length })}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {data.totals.invoiceCount}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.grossSales)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.discountTotal)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.taxTotal)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.netSales)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold text-destructive print:text-rose-700">
                      {money(data.totals.returnsTotal)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-extrabold">
                      {money(data.totals.netRevenue)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.cashTotal)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.cardTotal)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.otherPaymentsTotal)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </CardContent>
        </Card>
      </div>
    </PosPrintableReportLayout>
  )
})

interface CashVarianceReportSectionProps {
  filterInput: ReportFilterInput
  onlyWithVariance: boolean
  filtersSummary: FilterSummaryEntry[]
  reportTitle: string
  isAr: boolean
  onSelectXzSession: (sessionId: string) => void
}

const CashVarianceReportSection = React.memo(function CashVarianceReportSection({
  filterInput,
  onlyWithVariance,
  filtersSummary,
  reportTitle,
  isAr,
  onSelectXzSession,
}: CashVarianceReportSectionProps) {
  const { t } = useTranslation('pos')

  const { data, isFetching, isPlaceholderData, isError, error, refetch } = useQuery({
    queryKey: [REPORT_QUERY_PREFIX.CASH_VARIANCE, filterInput, onlyWithVariance],
    queryFn: () =>
      getPosCashVarianceReportServerFn({
        data: { ...filterInput, onlyWithVariance },
      }),
    placeholderData: keepPreviousData,
  })

  const { code: currencyCode, symbol: currencySymbol, decimalPlaces: currencyDecimals } =
    data?.currency ?? DEFAULT_CURRENCY
  const money = useCallback(
    (val: number | null | undefined, signed = false) =>
      formatPosMoney(
        val,
        { code: currencyCode, symbol: currencySymbol, decimalPlaces: currencyDecimals },
        { signed, locale: isAr ? 'ar-EG' : 'en-US' },
      ),
    [currencyCode, currencySymbol, currencyDecimals, isAr],
  )

  const columns = useMemo<ColumnDef<PosCashVarianceReportRow>[]>(
    () => [
      {
        accessorKey: 'registerCode',
        header: t('reports.colRegister', 'Register'),
        cell: ({ row }) => (
          <div>
            <div className="font-mono-numbers text-xs font-semibold">
              {row.original.registerCode}
            </div>
            <div className="text-xs text-muted-foreground print:text-slate-600">
              {row.original.branchName}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'openedByName',
        header: t('reports.colOperators', 'Opened / Closed By'),
        cell: ({ row }) => (
          <div className="text-xs">
            <div>
              {t('existingAudit.reports.openPrefix', { name: row.original.openedByName })}
            </div>
            <div className="text-muted-foreground print:text-slate-600">
              {t('existingAudit.reports.closePrefix', {
                name: row.original.closedByName ?? t('existingAudit.reports.stillOpen'),
              })}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: t('reports.colStatus', 'Status'),
        cell: ({ row }) => <Badge variant="secondary">{row.original.status}</Badge>,
      },
      {
        accessorKey: 'expectedCash',
        header: () => <div className="text-end">{t('reports.colExpected', 'Expected')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.expectedCash)}</div>
        ),
      },
      {
        accessorKey: 'actualCash',
        header: () => <div className="text-end">{t('reports.colActual', 'Actual')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">
            {row.original.actualCash !== null ? money(row.original.actualCash) : '—'}
          </div>
        ),
      },
      {
        accessorKey: 'cashVariance',
        header: () => <div className="text-end">{t('reports.colVariance', 'Variance')}</div>,
        cell: ({ row }) => {
          const v = row.original.cashVariance
          if (v === null) return <div className="text-end">—</div>
          return (
            <div
              className={`text-end font-mono-numbers font-semibold ${
                Math.abs(v) > 0.01
                  ? 'text-destructive print:text-rose-700'
                  : 'text-emerald-500 print:text-emerald-700'
              }`}
            >
              {money(v, true)}
            </div>
          )
        },
      },
      {
        accessorKey: 'varianceApproved',
        header: t('reports.colApproval', 'Approval'),
        cell: ({ row }) => {
          if (row.original.varianceApproved === null) return '—'
          return (
            <Badge variant={row.original.varianceApproved ? 'default' : 'destructive'}>
              {row.original.varianceApproved
                ? t('existingAudit.reports.approvedBadge')
                : t('existingAudit.reports.unapprovedBadge')}
            </Badge>
          )
        },
      },
      {
        id: 'xzReport',
        header: () => <div className="text-end print:hidden">{t('existingAudit.reports.colXz')}</div>,
        cell: ({ row }) => (
          <div className="flex justify-end print:hidden">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => onSelectXzSession(row.original.registerSessionId)}
            >
              <ReceiptText className="me-1 h-3.5 w-3.5" />
              {row.original.status === 'OPEN'
                ? t('existingAudit.reports.xReportBtn')
                : t('existingAudit.reports.zReportBtn')}
            </Button>
          </div>
        ),
      },
    ],
    [money, t, onSelectXzSession],
  )

  const table = useReactTable({
    data: data?.rows ?? EMPTY_VARIANCE_ROWS,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <PosPrintableReportLayout
      reportTitle={reportTitle}
      reportContext={data?.reportContext}
      filtersSummary={filtersSummary}
    >
      <div
        className={`space-y-4 transition-opacity ${
          isPlaceholderData || isFetching ? 'opacity-65' : 'opacity-100'
        }`}
      >
        {isError && <ReportErrorNotice error={error} onRetry={() => void refetch()} />}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 print-break-inside-avoid">
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiSessions')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {data?.totals.sessionsCount ?? 0}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiExpectedCash')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {money(data?.totals.totalExpectedCash)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiActualCounted')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {money(data?.totals.totalActualCash)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiCumulativeVariance')}
              </div>
              <div className="font-mono-numbers text-lg font-bold text-destructive print:text-rose-700">
                {money(data?.totals.totalVariance, true)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiUnapproved')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {data?.totals.unapprovedVarianceCount ?? 0}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="print:border-0 print:shadow-none">
          <CardHeader className="print:hidden">
            <CardTitle className="text-base">{reportTitle}</CardTitle>
            <CardDescription>{t('existingAudit.reports.cashVarianceDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="print:p-0">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((h) => (
                      <TableHead key={h.id}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="text-center text-muted-foreground">
                      {t('existingAudit.reports.emptyVariance')}
                    </TableCell>
                  </TableRow>
                ) : (
                  table.getRowModel().rows.map((r) => (
                    <TableRow key={r.id}>
                      {r.getVisibleCells().map((c) => (
                        <TableCell key={c.id}>
                          {flexRender(c.column.columnDef.cell, c.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
              {data && data.rows.length > 0 && (
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={3} className="font-bold">
                      {t('existingAudit.reports.totalSessions', {
                        count: data.totals.sessionsCount,
                      })}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.totalExpectedCash)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.totalActualCash)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.totalVariance, true)}
                    </TableCell>
                    <TableCell colSpan={2} />
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </CardContent>
        </Card>
      </div>
    </PosPrintableReportLayout>
  )
})

interface ProductSalesReportSectionProps {
  filterInput: ReportFilterInput
  productSearch: string
  filtersSummary: FilterSummaryEntry[]
  reportTitle: string
  isAr: boolean
}

const ProductSalesReportSection = React.memo(function ProductSalesReportSection({
  filterInput,
  productSearch,
  filtersSummary,
  reportTitle,
  isAr,
}: ProductSalesReportSectionProps) {
  const { t } = useTranslation('pos')
  const deferredSearch = useDeferredValue(productSearch)

  const { data, isFetching, isPlaceholderData, isError, error, refetch } = useQuery({
    queryKey: [REPORT_QUERY_PREFIX.PRODUCT_SALES, filterInput],
    queryFn: () => getPosProductSalesReportServerFn({ data: filterInput }),
    placeholderData: keepPreviousData,
  })

  const { code: currencyCode, symbol: currencySymbol, decimalPlaces: currencyDecimals } =
    data?.currency ?? DEFAULT_CURRENCY
  const money = useCallback(
    (val: number | null | undefined, signed = false) =>
      formatPosMoney(
        val,
        { code: currencyCode, symbol: currencySymbol, decimalPlaces: currencyDecimals },
        { signed, locale: isAr ? 'ar-EG' : 'en-US' },
      ),
    [currencyCode, currencySymbol, currencyDecimals, isAr],
  )

  const filteredRows = useMemo(() => {
    const rows = data?.rows ?? EMPTY_PRODUCT_ROWS
    const q = deferredSearch.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        r.productName.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.categoryName.toLowerCase().includes(q),
    )
  }, [data?.rows, deferredSearch])

  const columns = useMemo<ColumnDef<PosProductSalesReportRow>[]>(
    () => [
      {
        accessorKey: 'productName',
        header: t('reports.colProduct', 'Product & SKU'),
        cell: ({ row }) => (
          <div>
            <div dir="auto" className="font-medium">
              {row.original.productName}
            </div>
            <div className="font-mono-numbers text-[11px] text-muted-foreground print:text-slate-600">
              {row.original.sku} · {row.original.uom}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'categoryName',
        header: t('reports.colCategory', 'Category'),
        cell: ({ row }) => <Badge variant="outline">{row.original.categoryName}</Badge>,
      },
      {
        accessorKey: 'qtySold',
        header: () => <div className="text-end">{t('reports.colQty', 'Qty')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">
            {formatPosQuantity(row.original.qtySold)}
          </div>
        ),
      },
      {
        accessorKey: 'grossAmount',
        header: () => <div className="text-end">{t('reports.colGross', 'Gross')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.grossAmount)}</div>
        ),
      },
      {
        accessorKey: 'discountAmount',
        header: () => <div className="text-end">{t('reports.colDiscounts', 'Disc.')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.discountAmount)}</div>
        ),
      },
      {
        accessorKey: 'netAmount',
        header: () => <div className="text-end">{t('reports.colNet', 'Net Sales')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers font-bold">
            {money(row.original.netAmount)}
          </div>
        ),
      },
      {
        accessorKey: 'marginPercent',
        header: () => <div className="text-end">{t('reports.colMargin', 'Margin %')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{row.original.marginPercent.toFixed(1)}%</div>
        ),
      },
      {
        accessorKey: 'sharePercent',
        header: () => <div className="text-end">{t('reports.colShare', 'Share %')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{row.original.sharePercent.toFixed(1)}%</div>
        ),
      },
    ],
    [money, t],
  )

  const table = useReactTable({
    data: filteredRows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <PosPrintableReportLayout
      reportTitle={reportTitle}
      reportContext={data?.reportContext}
      filtersSummary={filtersSummary}
    >
      <div
        className={`space-y-4 transition-opacity ${
          isPlaceholderData || isFetching ? 'opacity-65' : 'opacity-100'
        }`}
      >
        {isError && <ReportErrorNotice error={error} onRetry={() => void refetch()} />}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 print-break-inside-avoid">
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiDistinctSkus')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {data?.totals.itemCount ?? 0}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiUnitsSold')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {formatPosQuantity(data?.totals.qtySold)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiNetProductSales')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {money(data?.totals.netAmount)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiEstGrossMargin')}
              </div>
              <div className="font-mono-numbers text-lg font-bold text-emerald-500 print:text-emerald-700">
                {money(data?.totals.grossMargin)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiMarginPercent')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {(data?.totals.marginPercent ?? 0).toFixed(1)}%
              </div>
            </CardContent>
          </Card>
        </div>

        {data && data.byCategory.length > 0 && (
          <Card className="print-break-inside-avoid">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">
                {t('existingAudit.reports.topCategoriesTitle')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {data.byCategory.slice(0, 6).map((c) => (
                <div key={c.categoryId} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{c.categoryName}</span>
                    <span className="font-mono-numbers font-semibold">
                      {money(c.netAmount)} ({c.sharePercent.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary print:bg-slate-800"
                      style={{ width: `${Math.min(100, c.sharePercent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card className="print:border-0 print:shadow-none">
          <CardHeader className="print:hidden">
            <CardTitle className="text-base">{reportTitle}</CardTitle>
          </CardHeader>
          <CardContent className="print:p-0">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((h) => (
                      <TableHead key={h.id}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="text-center text-muted-foreground">
                      {t('existingAudit.reports.emptyProducts')}
                    </TableCell>
                  </TableRow>
                ) : (
                  table.getRowModel().rows.map((r) => (
                    <TableRow key={r.id}>
                      {r.getVisibleCells().map((c) => (
                        <TableCell key={c.id}>
                          {flexRender(c.column.columnDef.cell, c.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
              {data && filteredRows.length > 0 && (
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={2} className="font-bold">
                      {t('existingAudit.reports.totalItems', {
                        count: data.totals.itemCount,
                      })}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {formatPosQuantity(data.totals.qtySold)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.grossAmount)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.discountAmount)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-extrabold">
                      {money(data.totals.netAmount)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {data.totals.marginPercent.toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">100.0%</TableCell>
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </CardContent>
        </Card>
      </div>
    </PosPrintableReportLayout>
  )
})

interface PaymentMixReportSectionProps {
  filterInput: ReportFilterInput
  filtersSummary: FilterSummaryEntry[]
  reportTitle: string
  isAr: boolean
}

const PaymentMixReportSection = React.memo(function PaymentMixReportSection({
  filterInput,
  filtersSummary,
  reportTitle,
  isAr,
}: PaymentMixReportSectionProps) {
  const { t } = useTranslation('pos')

  const { data, isFetching, isPlaceholderData, isError, error, refetch } = useQuery({
    queryKey: [REPORT_QUERY_PREFIX.PAYMENT_MIX, filterInput],
    queryFn: () => getPosPaymentMixReportServerFn({ data: filterInput }),
    placeholderData: keepPreviousData,
  })

  const { code: currencyCode, symbol: currencySymbol, decimalPlaces: currencyDecimals } =
    data?.currency ?? DEFAULT_CURRENCY
  const money = useCallback(
    (val: number | null | undefined, signed = false) =>
      formatPosMoney(
        val,
        { code: currencyCode, symbol: currencySymbol, decimalPlaces: currencyDecimals },
        { signed, locale: isAr ? 'ar-EG' : 'en-US' },
      ),
    [currencyCode, currencySymbol, currencyDecimals, isAr],
  )

  const columns = useMemo<ColumnDef<PosPaymentMixReportRow>[]>(
    () => [
      {
        accessorKey: 'paymentMethod',
        header: t('reports.colTender', 'Payment Method'),
        cell: ({ row }) => {
          const orig = row.original
          const label = isAr
            ? orig.paymentMethodNameAr || orig.paymentMethodName || orig.paymentMethod
            : orig.paymentMethodName || orig.paymentMethodNameAr || orig.paymentMethod
          return <span className="font-semibold">{label}</span>
        },
      },
      {
        accessorKey: 'transactionCount',
        header: () => <div className="text-end">{t('reports.colTxCount', 'Transactions')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{row.original.transactionCount}</div>
        ),
      },
      {
        accessorKey: 'totalAmount',
        header: () => <div className="text-end">{t('reports.colCollected', 'Collected')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers font-bold">
            {money(row.original.totalAmount)}
          </div>
        ),
      },
      {
        accessorKey: 'averageTicket',
        header: () => <div className="text-end">{t('reports.colAvgTicket', 'Avg Ticket')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.averageTicket)}</div>
        ),
      },
      {
        accessorKey: 'sharePercent',
        header: () => <div className="text-end">{t('reports.colShare', 'Share %')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{row.original.sharePercent.toFixed(1)}%</div>
        ),
      },
    ],
    [money, t],
  )

  const table = useReactTable({
    data: data?.rows ?? EMPTY_MIX_ROWS,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <PosPrintableReportLayout
      reportTitle={reportTitle}
      reportContext={data?.reportContext}
      filtersSummary={filtersSummary}
    >
      <div
        className={`space-y-4 transition-opacity ${
          isPlaceholderData || isFetching ? 'opacity-65' : 'opacity-100'
        }`}
      >
        {isError && <ReportErrorNotice error={error} onRetry={() => void refetch()} />}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 print-break-inside-avoid">
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiTotalCollected')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {money(data?.totals.totalAmount)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiTenderTransactions')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {data?.totals.transactionCount ?? 0}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">
                {t('existingAudit.reports.kpiAveragePayment')}
              </div>
              <div className="font-mono-numbers text-lg font-bold">
                {money(data?.totals.averageTicket)}
              </div>
            </CardContent>
          </Card>
        </div>

        {data && data.rows.length > 0 && (
          <Card className="print-break-inside-avoid">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">
                {t('existingAudit.reports.tenderShareTitle')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.rows.map((pm) => (
                <div key={pm.paymentMethod} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold">
                      {(isAr
                        ? pm.paymentMethodNameAr || pm.paymentMethodName || pm.paymentMethod
                        : pm.paymentMethodName || pm.paymentMethodNameAr || pm.paymentMethod)}{' '}
                      ({pm.transactionCount})
                    </span>
                    <span className="font-mono-numbers font-semibold">
                      {money(pm.totalAmount)} ({pm.sharePercent.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary print:bg-slate-800"
                      style={{ width: `${Math.min(100, pm.sharePercent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card className="print:border-0 print:shadow-none">
          <CardContent className="pt-6 print:p-0">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((h) => (
                      <TableHead key={h.id}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="text-center text-muted-foreground">
                      {t('existingAudit.reports.emptyPayments')}
                    </TableCell>
                  </TableRow>
                ) : (
                  table.getRowModel().rows.map((r) => (
                    <TableRow key={r.id}>
                      {r.getVisibleCells().map((c) => (
                        <TableCell key={c.id}>
                          {flexRender(c.column.columnDef.cell, c.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
              {data && data.rows.length > 0 && (
                <TableFooter>
                  <TableRow>
                    <TableCell className="font-bold">
                      {t('existingAudit.reports.totalLabel')}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {data.totals.transactionCount}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-extrabold">
                      {money(data.totals.totalAmount)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.averageTicket)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">100.0%</TableCell>
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </CardContent>
        </Card>
      </div>
    </PosPrintableReportLayout>
  )
})

export const PosReportsPanel: React.FC = () => {
  const { t, i18n } = useTranslation('pos')
  const queryClient = useQueryClient()
  const isAr = i18n.language.startsWith('ar')
  const [isPendingTab, startTransition] = useTransition()

  const [activeReport, setActiveReport] = useState<PosReportTab>('DAILY_SALES')
  const [branchId, setBranchId] = useState<string>('ALL')
  const [terminalId, setTerminalId] = useState<string>('ALL')
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')
  const [onlyWithVariance, setOnlyWithVariance] = useState<boolean>(false)
  const [productSearch, setProductSearch] = useState<string>('')
  const [exportErr, setExportErr] = useState<string | null>(null)
  const [xzSessionId, setXzSessionId] = useState<string | null>(null)

  const { data: options } = useQuery({
    queryKey: ['pos-report-filter-options'],
    queryFn: () => getPosReportFilterOptionsServerFn(),
    staleTime: 60_000,
  })

  const filteredTerminals = useMemo(() => {
    const allTerminals = options?.terminals ?? []
    if (branchId === 'ALL') return allTerminals
    return allTerminals.filter((tItem) => tItem.branchId === branchId)
  }, [options?.terminals, branchId])

  const handleBranchChange = useCallback(
    (nextBranchId: string) => {
      setBranchId(nextBranchId)
      if (nextBranchId !== 'ALL' && terminalId !== 'ALL') {
        const selectedTerm = options?.terminals.find((tItem) => tItem.id === terminalId)
        if (selectedTerm && selectedTerm.branchId !== nextBranchId) {
          setTerminalId('ALL')
        }
      }
    },
    [options?.terminals, terminalId],
  )

  const handleTabChange = useCallback((nextTab: PosReportTab) => {
    startTransition(() => {
      setActiveReport(nextTab)
    })
  }, [])

  const filterInput = useMemo<ReportFilterInput>(
    () => ({
      branchId: branchId !== 'ALL' ? branchId : undefined,
      terminalId: terminalId !== 'ALL' ? terminalId : undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
    }),
    [branchId, terminalId, fromDate, toDate],
  )

  const activeFetchingCount = useIsFetching({
    queryKey: [REPORT_QUERY_PREFIX[activeReport]],
  })
  const isFetchingActive = activeFetchingCount > 0 || isPendingTab

  const exportMutation = useMutation({
    mutationFn: () =>
      exportPosReportCsvServerFn({
        data: {
          reportType: activeReport,
          ...filterInput,
          onlyWithVariance,
        },
      }),
    onSuccess: (res) => {
      setExportErr(null)
      triggerCsvDownload(res.filename, res.content, res.mimeType)
    },
    onError: (err) =>
      setExportErr(
        err instanceof Error ? err.message : t('existingAudit.reports.exportFailed'),
      ),
  })

  const handleRefresh = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: [REPORT_QUERY_PREFIX[activeReport]],
    })
  }, [queryClient, activeReport])

  const activeBranchName = useMemo(
    () =>
      branchId === 'ALL'
        ? t('existingAudit.reports.allAuthorizedBranches')
        : options?.branches.find((b) => b.id === branchId)?.name ?? branchId,
    [branchId, options?.branches, t],
  )

  const activeTerminalName = useMemo(
    () =>
      terminalId === 'ALL'
        ? t('existingAudit.reports.allTerminals')
        : options?.terminals.find((tItem) => tItem.id === terminalId)?.code ?? terminalId,
    [terminalId, options?.terminals, t],
  )

  const filtersSummary = useMemo<FilterSummaryEntry[]>(
    () => [
      { label: t('existingAudit.reports.filterBranch'), value: activeBranchName },
      { label: t('existingAudit.reports.filterTerminal'), value: activeTerminalName },
      ...(fromDate ? [{ label: t('existingAudit.reports.filterFrom'), value: fromDate }] : []),
      ...(toDate ? [{ label: t('existingAudit.reports.filterTo'), value: toDate }] : []),
    ],
    [activeBranchName, activeTerminalName, fromDate, toDate, t],
  )

  const reportTitles = useMemo<Record<PosReportTab, string>>(
    () => ({
      DAILY_SALES: t('reports.dailySalesTitle', 'Terminal Daily Sales & Z-Summary'),
      CASH_VARIANCE: t('reports.cashVarianceTitle', 'Register Cash Variance & Reconciliation'),
      PRODUCT_SALES: t('reports.productSalesTitle', 'POS Sales by Product & Category'),
      PAYMENT_MIX: t('reports.paymentMixTitle', 'Payment Tender Mix Breakdown'),
    }),
    [t],
  )

  return (
    <div className="space-y-6">
      {exportErr && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive print:hidden">
          {exportErr}
        </div>
      )}

      {/* Report Tabs & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={activeReport === 'DAILY_SALES' ? 'default' : 'outline'}
            size="sm"
            onClick={() => handleTabChange('DAILY_SALES')}
          >
            <BarChart3 className="me-1.5 h-4 w-4" />
            {t('reports.tabDailySales', 'Daily Terminal Sales')}
          </Button>
          <Button
            type="button"
            variant={activeReport === 'CASH_VARIANCE' ? 'default' : 'outline'}
            size="sm"
            onClick={() => handleTabChange('CASH_VARIANCE')}
          >
            <Scale className="me-1.5 h-4 w-4" />
            {t('reports.tabCashVariance', 'Register Cash Variance')}
          </Button>
          <Button
            type="button"
            variant={activeReport === 'PRODUCT_SALES' ? 'default' : 'outline'}
            size="sm"
            onClick={() => handleTabChange('PRODUCT_SALES')}
          >
            <Package className="me-1.5 h-4 w-4" />
            {t('reports.tabProductSales', 'Sales by Product')}
          </Button>
          <Button
            type="button"
            variant={activeReport === 'PAYMENT_MIX' ? 'default' : 'outline'}
            size="sm"
            onClick={() => handleTabChange('PAYMENT_MIX')}
          >
            <CreditCard className="me-1.5 h-4 w-4" />
            {t('reports.tabPaymentMix', 'Payment Mix')}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleRefresh}>
            <RefreshCw className={`me-1.5 h-4 w-4 ${isFetchingActive ? 'animate-spin' : ''}`} />
            {t('reports.refresh', 'Refresh')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              printWithPageSize(
                'A4_LANDSCAPE',
                `POS-${activeReport}-${new Date().toISOString().slice(0, 10)}`,
              )
            }
          >
            <Printer className="me-1.5 h-4 w-4" />
            {t('reports.printPdf', 'Print / Save PDF')}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => exportMutation.mutate()}
            disabled={exportMutation.isPending}
          >
            <Download className="me-1.5 h-4 w-4" />
            {t('reports.exportCsv', 'Export CSV')}
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="print:hidden">
        <CardContent className="grid grid-cols-1 gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-5">
          <Select value={branchId} onValueChange={handleBranchChange}>
            <SelectTrigger>
              <SelectValue placeholder={t('existingAudit.reports.branchPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('existingAudit.reports.allBranches')}</SelectItem>
              {(options?.branches ?? []).map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={terminalId} onValueChange={setTerminalId}>
            <SelectTrigger>
              <SelectValue placeholder={t('existingAudit.reports.terminalPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('existingAudit.reports.allTerminals')}</SelectItem>
              {filteredTerminals.map((tItem) => (
                <SelectItem key={tItem.id} value={tItem.id}>
                  {tItem.code} — {tItem.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />

          {activeReport === 'CASH_VARIANCE' && (
            <div className="flex items-center gap-2">
              <Switch checked={onlyWithVariance} onCheckedChange={setOnlyWithVariance} />
              <span className="text-xs">{t('existingAudit.reports.onlyDiscrepancies')}</span>
            </div>
          )}

          {activeReport === 'PRODUCT_SALES' && (
            <div className="relative">
              <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder={t('existingAudit.reports.searchProductPlaceholder')}
                className="ps-8"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Active Report Section (only the active tab mounts its query and table) */}
      {activeReport === 'DAILY_SALES' && (
        <DailySalesReportSection
          filterInput={filterInput}
          filtersSummary={filtersSummary}
          reportTitle={reportTitles.DAILY_SALES}
          isAr={isAr}
        />
      )}

      {activeReport === 'CASH_VARIANCE' && (
        <CashVarianceReportSection
          filterInput={filterInput}
          onlyWithVariance={onlyWithVariance}
          filtersSummary={filtersSummary}
          reportTitle={reportTitles.CASH_VARIANCE}
          isAr={isAr}
          onSelectXzSession={setXzSessionId}
        />
      )}

      {activeReport === 'PRODUCT_SALES' && (
        <ProductSalesReportSection
          filterInput={filterInput}
          productSearch={productSearch}
          filtersSummary={filtersSummary}
          reportTitle={reportTitles.PRODUCT_SALES}
          isAr={isAr}
        />
      )}

      {activeReport === 'PAYMENT_MIX' && (
        <PaymentMixReportSection
          filterInput={filterInput}
          filtersSummary={filtersSummary}
          reportTitle={reportTitles.PAYMENT_MIX}
          isAr={isAr}
        />
      )}

      {xzSessionId && (
        <RegisterXZReportDialog
          registerSessionId={xzSessionId}
          open={Boolean(xzSessionId)}
          onOpenChange={(open) => !open && setXzSessionId(null)}
        />
      )}
    </div>
  )
}
