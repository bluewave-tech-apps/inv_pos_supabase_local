import React, { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  BarChart3,
  CreditCard,
  Download,
  Package,
  Printer,
  ReceiptText,
  RefreshCw,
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
  PosDailySalesReportRow,
  PosPaymentMixReportRow,
  PosProductSalesReportRow,
} from '../../types/pos.types'
import { formatPosMoney, formatPosQuantity } from '../../utils/pos-format'
import { printWithPageSize } from '../../utils/pos-print'
import { PosPrintableReportLayout } from '../reports/PosPrintableReportLayout'
import { RegisterXZReportDialog } from '../reports/RegisterXZReportDialog'

type PosReportTab = 'DAILY_SALES' | 'CASH_VARIANCE' | 'PRODUCT_SALES' | 'PAYMENT_MIX'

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

export const PosReportsPanel: React.FC = () => {
  const { t, i18n } = useTranslation('pos')
  const isAr = i18n.language.startsWith('ar')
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
  })

  const filterInput = {
    branchId: branchId !== 'ALL' ? branchId : undefined,
    terminalId: terminalId !== 'ALL' ? terminalId : undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
  }

  const { data: salesData, isFetching: isFetchingSales, refetch: refetchSales } = useQuery({
    queryKey: ['pos-terminal-sales-report', filterInput],
    enabled: activeReport === 'DAILY_SALES',
    queryFn: () => getPosTerminalSalesReportServerFn({ data: filterInput }),
  })

  const {
    data: varianceData,
    isFetching: isFetchingVar,
    refetch: refetchVariance,
  } = useQuery({
    queryKey: ['pos-cash-variance-report', filterInput, onlyWithVariance],
    enabled: activeReport === 'CASH_VARIANCE',
    queryFn: () =>
      getPosCashVarianceReportServerFn({
        data: { ...filterInput, onlyWithVariance },
      }),
  })

  const {
    data: productData,
    isFetching: isFetchingProd,
    refetch: refetchProd,
  } = useQuery({
    queryKey: ['pos-product-sales-report', filterInput],
    enabled: activeReport === 'PRODUCT_SALES',
    queryFn: () => getPosProductSalesReportServerFn({ data: filterInput }),
  })

  const {
    data: paymentMixData,
    isFetching: isFetchingMix,
    refetch: refetchMix,
  } = useQuery({
    queryKey: ['pos-payment-mix-report', filterInput],
    enabled: activeReport === 'PAYMENT_MIX',
    queryFn: () => getPosPaymentMixReportServerFn({ data: filterInput }),
  })

  const activeCurrency =
    (activeReport === 'DAILY_SALES'
      ? salesData?.currency
      : activeReport === 'CASH_VARIANCE'
        ? varianceData?.currency
        : activeReport === 'PRODUCT_SALES'
          ? productData?.currency
          : paymentMixData?.currency) ?? { code: 'USD', symbol: '$', decimalPlaces: 2 }

  const activeContext =
    activeReport === 'DAILY_SALES'
      ? salesData?.reportContext
      : activeReport === 'CASH_VARIANCE'
        ? varianceData?.reportContext
        : activeReport === 'PRODUCT_SALES'
          ? productData?.reportContext
          : paymentMixData?.reportContext

  const money = (val: number | null | undefined, signed = false) =>
    formatPosMoney(val, activeCurrency, { signed, locale: isAr ? 'ar-EG' : 'en-US' })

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
    onError: (err) => setExportErr(err instanceof Error ? err.message : t('existingAudit.reports.exportFailed')),
  })

  const handleRefresh = () => {
    if (activeReport === 'DAILY_SALES') void refetchSales()
    else if (activeReport === 'CASH_VARIANCE') void refetchVariance()
    else if (activeReport === 'PRODUCT_SALES') void refetchProd()
    else void refetchMix()
  }

  const isFetchingAny = isFetchingSales || isFetchingVar || isFetchingProd || isFetchingMix

  const filteredProductRows = useMemo(() => {
    const rows = productData?.rows ?? []
    const q = productSearch.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        r.productName.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.categoryName.toLowerCase().includes(q)
    )
  }, [productData?.rows, productSearch])

  const salesColumns = useMemo<ColumnDef<PosDailySalesReportRow>[]>(
    () => [
      { accessorKey: 'date', header: t('reports.colDate', 'Date') },
      {
        accessorKey: 'terminalCode',
        header: t('reports.colTerminal', 'Terminal'),
        cell: ({ row }) => (
          <div>
            <div className="font-mono-numbers text-xs font-semibold">{row.original.terminalCode}</div>
            <div className="text-xs text-muted-foreground print:text-slate-600">
              {row.original.terminalName}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'invoiceCount',
        header: () => <div className="text-end">{t('reports.colInvoices', 'Inv.')}</div>,
        cell: ({ row }) => <div className="text-end font-mono-numbers">{row.original.invoiceCount}</div>,
      },
      {
        accessorKey: 'grossSales',
        header: () => <div className="text-end">{t('reports.colGross', 'Gross')}</div>,
        cell: ({ row }) => <div className="text-end font-mono-numbers">{money(row.original.grossSales)}</div>,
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
        cell: ({ row }) => <div className="text-end font-mono-numbers">{money(row.original.taxTotal)}</div>,
      },
      {
        accessorKey: 'netSales',
        header: () => <div className="text-end">{t('reports.colBilled', 'Billed')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers font-medium">{money(row.original.netSales)}</div>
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
        cell: ({ row }) => <div className="text-end font-mono-numbers">{money(row.original.cashTotal)}</div>,
      },
      {
        accessorKey: 'cardTotal',
        header: () => <div className="text-end">{t('reports.colCard', 'Card')}</div>,
        cell: ({ row }) => <div className="text-end font-mono-numbers">{money(row.original.cardTotal)}</div>,
      },
      {
        accessorKey: 'otherPaymentsTotal',
        header: () => <div className="text-end">{t('reports.colOtherTenders', 'Other')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.otherPaymentsTotal)}</div>
        ),
      },
    ],
    [activeCurrency]
  )

  const varianceColumns = useMemo<ColumnDef<PosCashVarianceReportRow>[]>(
    () => [
      {
        accessorKey: 'registerCode',
        header: t('reports.colRegister', 'Register'),
        cell: ({ row }) => (
          <div>
            <div className="font-mono-numbers text-xs font-semibold">{row.original.registerCode}</div>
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
        cell: ({ row }) => <div className="text-end font-mono-numbers">{money(row.original.expectedCash)}</div>,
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
                Math.abs(v) > 0.01 ? 'text-destructive print:text-rose-700' : 'text-emerald-500 print:text-emerald-700'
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
              onClick={() => setXzSessionId(row.original.registerSessionId)}
            >
              <ReceiptText className="h-3.5 w-3.5 me-1" />
              {row.original.status === 'OPEN'
                ? t('existingAudit.reports.xReportBtn')
                : t('existingAudit.reports.zReportBtn')}
            </Button>
          </div>
        ),
      },
    ],
    [activeCurrency, t, isAr]
  )

  const productColumns = useMemo<ColumnDef<PosProductSalesReportRow>[]>(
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
          <div className="text-end font-mono-numbers">{formatPosQuantity(row.original.qtySold)}</div>
        ),
      },
      {
        accessorKey: 'grossAmount',
        header: () => <div className="text-end">{t('reports.colGross', 'Gross')}</div>,
        cell: ({ row }) => <div className="text-end font-mono-numbers">{money(row.original.grossAmount)}</div>,
      },
      {
        accessorKey: 'discountAmount',
        header: () => <div className="text-end">{t('reports.colDiscounts', 'Disc.')}</div>,
        cell: ({ row }) => <div className="text-end font-mono-numbers">{money(row.original.discountAmount)}</div>,
      },
      {
        accessorKey: 'netAmount',
        header: () => <div className="text-end">{t('reports.colNet', 'Net Sales')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers font-bold">{money(row.original.netAmount)}</div>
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
    [activeCurrency]
  )

  const paymentMixColumns = useMemo<ColumnDef<PosPaymentMixReportRow>[]>(
    () => [
      {
        accessorKey: 'paymentMethod',
        header: t('reports.colTender', 'Payment Method'),
        cell: ({ row }) => <span className="font-semibold">{row.original.paymentMethod}</span>,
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
          <div className="text-end font-mono-numbers font-bold">{money(row.original.totalAmount)}</div>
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
    [activeCurrency]
  )

  const salesTable = useReactTable({
    data: salesData?.rows ?? [],
    columns: salesColumns,
    getCoreRowModel: getCoreRowModel(),
  })

  const varianceTable = useReactTable({
    data: varianceData?.rows ?? [],
    columns: varianceColumns,
    getCoreRowModel: getCoreRowModel(),
  })

  const productTable = useReactTable({
    data: filteredProductRows,
    columns: productColumns,
    getCoreRowModel: getCoreRowModel(),
  })

  const paymentMixTable = useReactTable({
    data: paymentMixData?.rows ?? [],
    columns: paymentMixColumns,
    getCoreRowModel: getCoreRowModel(),
  })

  const activeBranchName =
    branchId === 'ALL'
      ? t('existingAudit.reports.allAuthorizedBranches')
      : options?.branches.find((b) => b.id === branchId)?.name ?? branchId
  const activeTerminalName =
    terminalId === 'ALL'
      ? t('existingAudit.reports.allTerminals')
      : options?.terminals.find((tItem) => tItem.id === terminalId)?.code ?? terminalId

  const reportTitles: Record<PosReportTab, string> = {
    DAILY_SALES: t('reports.dailySalesTitle', 'Terminal Daily Sales & Z-Summary'),
    CASH_VARIANCE: t('reports.cashVarianceTitle', 'Register Cash Variance & Reconciliation'),
    PRODUCT_SALES: t('reports.productSalesTitle', 'POS Sales by Product & Category'),
    PAYMENT_MIX: t('reports.paymentMixTitle', 'Payment Tender Mix Breakdown'),
  }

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
            variant={activeReport === 'DAILY_SALES' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveReport('DAILY_SALES')}
          >
            <BarChart3 className="me-1.5 h-4 w-4" />
            {t('reports.tabDailySales', 'Daily Terminal Sales')}
          </Button>
          <Button
            variant={activeReport === 'CASH_VARIANCE' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveReport('CASH_VARIANCE')}
          >
            <Scale className="me-1.5 h-4 w-4" />
            {t('reports.tabCashVariance', 'Register Cash Variance')}
          </Button>
          <Button
            variant={activeReport === 'PRODUCT_SALES' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveReport('PRODUCT_SALES')}
          >
            <Package className="me-1.5 h-4 w-4" />
            {t('reports.tabProductSales', 'Sales by Product')}
          </Button>
          <Button
            variant={activeReport === 'PAYMENT_MIX' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveReport('PAYMENT_MIX')}
          >
            <CreditCard className="me-1.5 h-4 w-4" />
            {t('reports.tabPaymentMix', 'Payment Mix')}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh}>
            <RefreshCw className={`me-1.5 h-4 w-4 ${isFetchingAny ? 'animate-spin' : ''}`} />
            {t('reports.refresh', 'Refresh')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              printWithPageSize('A4_LANDSCAPE', `POS-${activeReport}-${new Date().toISOString().slice(0, 10)}`)
            }
          >
            <Printer className="me-1.5 h-4 w-4" />
            {t('reports.printPdf', 'Print / Save PDF')}
          </Button>
          <Button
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
          <Select value={branchId} onValueChange={setBranchId}>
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
              {(options?.terminals ?? []).map((tItem) => (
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

      {/* Printable Report Body */}
      <PosPrintableReportLayout
        reportTitle={reportTitles[activeReport]}
        reportContext={activeContext}
        filtersSummary={[
          { label: t('existingAudit.reports.filterBranch'), value: activeBranchName },
          { label: t('existingAudit.reports.filterTerminal'), value: activeTerminalName },
          ...(fromDate ? [{ label: t('existingAudit.reports.filterFrom'), value: fromDate }] : []),
          ...(toDate ? [{ label: t('existingAudit.reports.filterTo'), value: toDate }] : []),
        ]}
      >
        {/* TAB 1: DAILY TERMINAL SALES */}
        {activeReport === 'DAILY_SALES' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 print-break-inside-avoid">
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiGrossSales')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {money(salesData?.totals.grossSales)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiDiscounts')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {money(salesData?.totals.discountTotal)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiTaxVat')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {money(salesData?.totals.taxTotal)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiTotalBilled')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {money(salesData?.totals.netSales)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiReturns')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold text-destructive print:text-rose-700">
                    {money(salesData?.totals.returnsTotal)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiNetRevenue')}
                  </div>
                  <div className="font-mono-numbers text-lg font-extrabold text-primary print:text-slate-950">
                    {money(salesData?.totals.netRevenue)}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="print:border-0 print:shadow-none">
              <CardHeader className="print:hidden">
                <CardTitle className="text-base">{reportTitles.DAILY_SALES}</CardTitle>
                <CardDescription>
                  {t('existingAudit.reports.dailySalesDesc', {
                    netRevenue: money(salesData?.totals.netRevenue),
                    count: salesData?.totals.invoiceCount ?? 0,
                    avgTicket: money(salesData?.totals.averageTicket),
                  })}
                </CardDescription>
              </CardHeader>
              <CardContent className="print:p-0">
                <Table>
                  <TableHeader>
                    {salesTable.getHeaderGroups().map((hg) => (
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
                    {salesTable.getRowModel().rows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={salesColumns.length} className="text-center text-muted-foreground">
                          {t('existingAudit.reports.emptySales')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      salesTable.getRowModel().rows.map((r) => (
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
                  {salesData && salesData.rows.length > 0 && (
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={2} className="font-bold">
                          {t('existingAudit.reports.totalRows', { count: salesData.rows.length })}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {salesData.totals.invoiceCount}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(salesData.totals.grossSales)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(salesData.totals.discountTotal)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(salesData.totals.taxTotal)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(salesData.totals.netSales)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold text-destructive print:text-rose-700">
                          {money(salesData.totals.returnsTotal)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-extrabold">
                          {money(salesData.totals.netRevenue)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(salesData.totals.cashTotal)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(salesData.totals.cardTotal)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(salesData.totals.otherPaymentsTotal)}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 2: CASH VARIANCE */}
        {activeReport === 'CASH_VARIANCE' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 print-break-inside-avoid">
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiSessions')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {varianceData?.totals.sessionsCount ?? 0}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiExpectedCash')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {money(varianceData?.totals.totalExpectedCash)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiActualCounted')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {money(varianceData?.totals.totalActualCash)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiCumulativeVariance')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold text-destructive print:text-rose-700">
                    {money(varianceData?.totals.totalVariance, true)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiUnapproved')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {varianceData?.totals.unapprovedVarianceCount ?? 0}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="print:border-0 print:shadow-none">
              <CardHeader className="print:hidden">
                <CardTitle className="text-base">{reportTitles.CASH_VARIANCE}</CardTitle>
                <CardDescription>
                  {t('existingAudit.reports.cashVarianceDesc')}
                </CardDescription>
              </CardHeader>
              <CardContent className="print:p-0">
                <Table>
                  <TableHeader>
                    {varianceTable.getHeaderGroups().map((hg) => (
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
                    {varianceTable.getRowModel().rows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={varianceColumns.length} className="text-center text-muted-foreground">
                          {t('existingAudit.reports.emptyVariance')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      varianceTable.getRowModel().rows.map((r) => (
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
                  {varianceData && varianceData.rows.length > 0 && (
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={3} className="font-bold">
                          {t('existingAudit.reports.totalSessions', {
                            count: varianceData.totals.sessionsCount,
                          })}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(varianceData.totals.totalExpectedCash)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(varianceData.totals.totalActualCash)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(varianceData.totals.totalVariance, true)}
                        </TableCell>
                        <TableCell colSpan={2} />
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 3: SALES BY PRODUCT & CATEGORY */}
        {activeReport === 'PRODUCT_SALES' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 print-break-inside-avoid">
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiDistinctSkus')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {productData?.totals.itemCount ?? 0}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiUnitsSold')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {formatPosQuantity(productData?.totals.qtySold)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiNetProductSales')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {money(productData?.totals.netAmount)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiEstGrossMargin')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold text-emerald-500 print:text-emerald-700">
                    {money(productData?.totals.grossMargin)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiMarginPercent')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {(productData?.totals.marginPercent ?? 0).toFixed(1)}%
                  </div>
                </CardContent>
              </Card>
            </div>

            {productData && productData.byCategory.length > 0 && (
              <Card className="print-break-inside-avoid">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    {t('existingAudit.reports.topCategoriesTitle')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {productData.byCategory.slice(0, 6).map((c) => (
                    <div key={c.categoryId} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium">{c.categoryName}</span>
                        <span className="font-mono-numbers font-semibold">
                          {money(c.netAmount)} ({c.sharePercent.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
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
                <CardTitle className="text-base">{reportTitles.PRODUCT_SALES}</CardTitle>
              </CardHeader>
              <CardContent className="print:p-0">
                <Table>
                  <TableHeader>
                    {productTable.getHeaderGroups().map((hg) => (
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
                    {productTable.getRowModel().rows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={productColumns.length} className="text-center text-muted-foreground">
                          {t('existingAudit.reports.emptyProducts')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      productTable.getRowModel().rows.map((r) => (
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
                  {productData && filteredProductRows.length > 0 && (
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={2} className="font-bold">
                          {t('existingAudit.reports.totalItems', {
                            count: productData.totals.itemCount,
                          })}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {formatPosQuantity(productData.totals.qtySold)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(productData.totals.grossAmount)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(productData.totals.discountAmount)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-extrabold">
                          {money(productData.totals.netAmount)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {productData.totals.marginPercent.toFixed(1)}%
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">100.0%</TableCell>
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 4: PAYMENT TENDER MIX */}
        {activeReport === 'PAYMENT_MIX' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 print-break-inside-avoid">
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiTotalCollected')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {money(paymentMixData?.totals.totalAmount)}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiTenderTransactions')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {paymentMixData?.totals.transactionCount ?? 0}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-[11px] text-muted-foreground">
                    {t('existingAudit.reports.kpiAveragePayment')}
                  </div>
                  <div className="font-mono-numbers text-lg font-bold">
                    {money(paymentMixData?.totals.averageTicket)}
                  </div>
                </CardContent>
              </Card>
            </div>

            {paymentMixData && paymentMixData.rows.length > 0 && (
              <Card className="print-break-inside-avoid">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    {t('existingAudit.reports.tenderShareTitle')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {paymentMixData.rows.map((pm) => (
                    <div key={pm.paymentMethod} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold">
                          {pm.paymentMethod} ({pm.transactionCount})
                        </span>
                        <span className="font-mono-numbers font-semibold">
                          {money(pm.totalAmount)} ({pm.sharePercent.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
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
                    {paymentMixTable.getHeaderGroups().map((hg) => (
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
                    {paymentMixTable.getRowModel().rows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={paymentMixColumns.length} className="text-center text-muted-foreground">
                          {t('existingAudit.reports.emptyPayments')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      paymentMixTable.getRowModel().rows.map((r) => (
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
                  {paymentMixData && paymentMixData.rows.length > 0 && (
                    <TableFooter>
                      <TableRow>
                        <TableCell className="font-bold">
                          {t('existingAudit.reports.totalLabel')}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {paymentMixData.totals.transactionCount}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-extrabold">
                          {money(paymentMixData.totals.totalAmount)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">
                          {money(paymentMixData.totals.averageTicket)}
                        </TableCell>
                        <TableCell className="text-end font-mono-numbers font-bold">100.0%</TableCell>
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </CardContent>
            </Card>
          </div>
        )}
      </PosPrintableReportLayout>

      <RegisterXZReportDialog
        registerSessionId={xzSessionId}
        open={Boolean(xzSessionId)}
        onOpenChange={(open) => !open && setXzSessionId(null)}
      />
    </div>
  )
}
