import React, { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { BarChart3, Download, RefreshCw, Scale } from 'lucide-react'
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
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  exportPosReportCsvServerFn,
  getPosCashVarianceReportServerFn,
  getPosReportFilterOptionsServerFn,
  getPosTerminalSalesReportServerFn,
} from '../../api/pos-reports.api'
import type { PosCashVarianceReportRow } from '../../services/pos-reports.service'
import type { PosDailySalesReportRow } from '../../types/pos.types'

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
  const [activeReport, setActiveReport] = useState<'DAILY_SALES' | 'CASH_VARIANCE'>('DAILY_SALES')
  const [branchId, setBranchId] = useState<string>('ALL')
  const [terminalId, setTerminalId] = useState<string>('ALL')
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')
  const [onlyWithVariance, setOnlyWithVariance] = useState<boolean>(false)
  const [exportErr, setExportErr] = useState<string | null>(null)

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
    onError: (err) => setExportErr(err instanceof Error ? err.message : 'Failed to export report.'),
  })

  const salesColumns = React.useMemo<ColumnDef<PosDailySalesReportRow>[]>(
    () => [
      { accessorKey: 'date', header: 'Date' },
      {
        accessorKey: 'terminalCode',
        header: 'Terminal',
        cell: ({ row }) => (
          <div>
            <div className="font-mono text-xs font-semibold">{row.original.terminalCode}</div>
            <div className="text-xs text-muted-foreground">{row.original.terminalName}</div>
          </div>
        ),
      },
      { accessorKey: 'invoiceCount', header: 'Invoices' },
      {
        accessorKey: 'grossSales',
        header: 'Gross',
        cell: ({ row }) => <span className="font-mono">${row.original.grossSales.toFixed(2)}</span>,
      },
      {
        accessorKey: 'discountTotal',
        header: 'Discounts',
        cell: ({ row }) => (
          <span className="font-mono">${row.original.discountTotal.toFixed(2)}</span>
        ),
      },
      {
        accessorKey: 'taxTotal',
        header: 'Tax',
        cell: ({ row }) => <span className="font-mono">${row.original.taxTotal.toFixed(2)}</span>,
      },
      {
        accessorKey: 'netSales',
        header: 'Net Sales',
        cell: ({ row }) => (
          <span className="font-mono font-semibold">${row.original.netSales.toFixed(2)}</span>
        ),
      },
      {
        accessorKey: 'returnsTotal',
        header: 'Returns',
        cell: ({ row }) => (
          <span className="font-mono text-destructive">
            ${row.original.returnsTotal.toFixed(2)}
          </span>
        ),
      },
      {
        accessorKey: 'cashTotal',
        header: 'Cash',
        cell: ({ row }) => <span className="font-mono">${row.original.cashTotal.toFixed(2)}</span>,
      },
      {
        accessorKey: 'cardTotal',
        header: 'Card',
        cell: ({ row }) => <span className="font-mono">${row.original.cardTotal.toFixed(2)}</span>,
      },
    ],
    []
  )

  const varianceColumns = React.useMemo<ColumnDef<PosCashVarianceReportRow>[]>(
    () => [
      {
        accessorKey: 'registerCode',
        header: 'Register',
        cell: ({ row }) => (
          <div>
            <div className="font-mono text-xs font-semibold">{row.original.registerCode}</div>
            <div className="text-xs text-muted-foreground">{row.original.branchName}</div>
          </div>
        ),
      },
      {
        accessorKey: 'openedByName',
        header: 'Opened / Closed By',
        cell: ({ row }) => (
          <div className="text-xs">
            <div>Open: {row.original.openedByName}</div>
            <div className="text-muted-foreground">Close: {row.original.closedByName ?? 'Open'}</div>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <Badge variant="secondary">{row.original.status}</Badge>,
      },
      {
        accessorKey: 'expectedCash',
        header: 'Expected',
        cell: ({ row }) => <span className="font-mono">${row.original.expectedCash.toFixed(2)}</span>,
      },
      {
        accessorKey: 'actualCash',
        header: 'Actual Count',
        cell: ({ row }) => (
          <span className="font-mono">
            {row.original.actualCash !== null ? `$${row.original.actualCash.toFixed(2)}` : '—'}
          </span>
        ),
      },
      {
        accessorKey: 'cashVariance',
        header: 'Variance',
        cell: ({ row }) => {
          const v = row.original.cashVariance
          if (v === null) return '—'
          return (
            <span className={`font-mono font-semibold ${Math.abs(v) > 0.01 ? 'text-destructive' : ''}`}>
              {v >= 0 ? '+' : ''}
              {v.toFixed(2)}
            </span>
          )
        },
      },
      {
        accessorKey: 'varianceApproved',
        header: 'Approval',
        cell: ({ row }) => {
          if (row.original.varianceApproved === null) return '—'
          return (
            <Badge variant={row.original.varianceApproved ? 'default' : 'destructive'}>
              {row.original.varianceApproved ? 'Approved' : 'Unapproved'}
            </Badge>
          )
        },
      },
    ],
    []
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

  return (
    <div className="space-y-6">
      {exportErr && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {exportErr}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button
            variant={activeReport === 'DAILY_SALES' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveReport('DAILY_SALES')}
          >
            <BarChart3 className="mr-1.5 h-4 w-4" /> Daily Terminal Sales
          </Button>
          <Button
            variant={activeReport === 'CASH_VARIANCE' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveReport('CASH_VARIANCE')}
          >
            <Scale className="mr-1.5 h-4 w-4" /> Register Cash Variance
          </Button>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              activeReport === 'DAILY_SALES' ? void refetchSales() : void refetchVariance()
            }
          >
            <RefreshCw
              className={`mr-1.5 h-4 w-4 ${isFetchingSales || isFetchingVar ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => exportMutation.mutate()}
            disabled={exportMutation.isPending}
          >
            <Download className="mr-1.5 h-4 w-4" /> Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-5">
          <Select value={branchId} onValueChange={setBranchId}>
            <SelectTrigger>
              <SelectValue placeholder="Branch" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Branches</SelectItem>
              {(options?.branches ?? []).map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={terminalId} onValueChange={setTerminalId}>
            <SelectTrigger>
              <SelectValue placeholder="Terminal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Terminals</SelectItem>
              {(options?.terminals ?? []).map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.code} — {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />

          {activeReport === 'CASH_VARIANCE' && (
            <div className="flex items-center gap-2">
              <Switch checked={onlyWithVariance} onCheckedChange={setOnlyWithVariance} />
              <span className="text-xs">Only Discrepancies</span>
            </div>
          )}
        </CardContent>
      </Card>

      {activeReport === 'DAILY_SALES' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Terminal Z-Report & Payment Summary</CardTitle>
            <CardDescription>
              Total Net Sales: ${(salesData?.totals.netSales ?? 0).toFixed(2)} across{' '}
              {salesData?.totals.invoiceCount ?? 0} invoices
            </CardDescription>
          </CardHeader>
          <CardContent>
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
                      No POS sales records match your filters.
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
            </Table>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cash Register Variance & Reconciliation Report</CardTitle>
            <CardDescription>
              Cumulative Variance: ${(varianceData?.totals.totalVariance ?? 0).toFixed(2)} &middot;
              Unapproved Discrepancies: {varianceData?.totals.unapprovedVarianceCount ?? 0}
            </CardDescription>
          </CardHeader>
          <CardContent>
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
                    <TableCell
                      colSpan={varianceColumns.length}
                      className="text-center text-muted-foreground"
                    >
                      No register sessions match your filters.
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
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

