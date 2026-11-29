import React, { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { Download, Printer, RefreshCw, Users } from 'lucide-react'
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
  getPosEmployeePerformanceReportServerFn,
  getPosReportFilterOptionsServerFn,
} from '../../api/pos-reports.api'
import type { PosEmployeePerformanceRow } from '../../types/pos.types'
import { formatPosMoney } from '../../utils/pos-format'
import { printWithPageSize } from '../../utils/pos-print'
import { PosPrintableReportLayout } from '../reports/PosPrintableReportLayout'

export const PosEmployeePerformancePanel: React.FC = () => {
  const [branchId, setBranchId] = useState<string>('ALL')
  const [terminalId, setTerminalId] = useState<string>('ALL')
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')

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

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['pos-employee-performance', filterInput],
    queryFn: () => getPosEmployeePerformanceReportServerFn({ data: filterInput }),
  })

  const currency = data?.currency ?? { code: 'USD', symbol: '$', decimalPlaces: 2 }
  const money = (v: number | null | undefined, signed = false) =>
    formatPosMoney(v, currency, { signed, locale: 'en-US' })

  const exportMutation = useMutation({
    mutationFn: () =>
      exportPosReportCsvServerFn({
        data: {
          reportType: 'EMPLOYEE_PERFORMANCE',
          ...filterInput,
        },
      }),
    onSuccess: (res) => {
      const blob = new Blob([res.content], { type: res.mimeType })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = res.filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    },
  })

  const columns = useMemo<ColumnDef<PosEmployeePerformanceRow>[]>(
    () => [
      {
        accessorKey: 'employeeName',
        header: 'Cashier',
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.employeeName}</div>
            <div className="font-mono-numbers text-xs text-muted-foreground print:text-slate-600">
              {row.original.employeeCode ?? `#${row.original.employeeId}`}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'shiftCount',
        header: () => <div className="text-end">Shifts</div>,
        cell: ({ row }) => <div className="text-end font-mono-numbers">{row.original.shiftCount}</div>,
      },
      {
        accessorKey: 'salesCount',
        header: () => <div className="text-end">Sales</div>,
        cell: ({ row }) => <div className="text-end font-mono-numbers">{row.original.salesCount}</div>,
      },
      {
        accessorKey: 'grossSales',
        header: () => <div className="text-end">Gross Sales</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers font-semibold">{money(row.original.grossSales)}</div>
        ),
      },
      {
        accessorKey: 'averageTicket',
        header: () => <div className="text-end">Avg Ticket</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.averageTicket)}</div>
        ),
      },
      {
        accessorKey: 'discountsGranted',
        header: () => <div className="text-end">Discounts</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.discountsGranted)}</div>
        ),
      },
      {
        accessorKey: 'returnsProcessed',
        header: () => <div className="text-end">Returns (# / Amt)</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers text-destructive print:text-rose-700">
            {row.original.returnsProcessed} ({money(row.original.returnsTotal ?? 0)})
          </div>
        ),
      },
      {
        accessorKey: 'netSales',
        header: () => <div className="text-end">Net Sales</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers font-bold">
            {money(row.original.netSales ?? row.original.grossSales)}
          </div>
        ),
      },
      {
        accessorKey: 'voidsCount',
        header: () => <div className="text-end">Voids</div>,
        cell: ({ row }) => <div className="text-end font-mono-numbers">{row.original.voidsCount}</div>,
      },
      {
        accessorKey: 'cashVarianceTotal',
        header: () => <div className="text-end">Cash Variance</div>,
        cell: ({ row }) => {
          const v = row.original.cashVarianceTotal
          return (
            <div
              className={`text-end font-mono-numbers ${
                Math.abs(v) > 0.01 ? 'font-semibold text-destructive print:text-rose-700' : ''
              }`}
            >
              {money(v, true)}
            </div>
          )
        },
      },
    ],
    [currency]
  )

  const table = useReactTable({
    data: data?.rows ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const activeBranchName =
    branchId === 'ALL'
      ? 'All Authorized Branches'
      : options?.branches.find((b) => b.id === branchId)?.name ?? branchId
  const activeTerminalName =
    terminalId === 'ALL'
      ? 'All Terminals'
      : options?.terminals.find((t) => t.id === terminalId)?.code ?? terminalId

  return (
    <div className="space-y-6">
      <Card className="print:hidden">
        <CardContent className="flex flex-wrap items-end justify-between gap-4 pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-52 space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Branch Scope</span>
              <Select value={branchId} onValueChange={setBranchId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Authorized Branches</SelectItem>
                  {(options?.branches ?? []).map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-48 space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Terminal</span>
              <Select value={terminalId} onValueChange={setTerminalId}>
                <SelectTrigger>
                  <SelectValue />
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
            </div>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-40" />
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-40" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              <RefreshCw className={`mr-1.5 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                printWithPageSize(
                  'A4_LANDSCAPE',
                  `POS-Employee-Performance-${new Date().toISOString().slice(0, 10)}`
                )
              }
            >
              <Printer className="mr-1.5 h-4 w-4" /> Print / Save PDF
            </Button>
            <Button
              size="sm"
              onClick={() => exportMutation.mutate()}
              disabled={exportMutation.isPending}
            >
              <Download className="mr-1.5 h-4 w-4" /> Export CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      <PosPrintableReportLayout
        reportTitle="Cashier Performance & Shift Leaderboard"
        reportContext={data?.reportContext}
        filtersSummary={[
          { label: 'Branch', value: activeBranchName },
          { label: 'Terminal', value: activeTerminalName },
          ...(fromDate ? [{ label: 'From', value: fromDate }] : []),
          ...(toDate ? [{ label: 'To', value: toDate }] : []),
        ]}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 print-break-inside-avoid">
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">Active Cashiers</div>
              <div className="font-mono-numbers text-lg font-bold">{data?.rows.length ?? 0}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">Gross Sales</div>
              <div className="font-mono-numbers text-lg font-bold">{money(data?.totals.grossSales)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">Net Sales</div>
              <div className="font-mono-numbers text-lg font-bold">{money(data?.totals.netSales)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">Avg Ticket</div>
              <div className="font-mono-numbers text-lg font-bold">{money(data?.totals.averageTicket)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] text-muted-foreground">Total Variance</div>
              <div className="font-mono-numbers text-lg font-bold">
                {money(data?.totals.cashVarianceTotal, true)}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="print:border-0 print:shadow-none">
          <CardHeader className="print:hidden">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-primary" />
              Cashier Shift, Average Ticket & Variance Leaderboard
            </CardTitle>
            <CardDescription>
              Aggregated across closed register counts, POS invoices, returns, and shifts.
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
                      No cashier performance metrics in selected range.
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
                    <TableCell className="font-bold">TOTAL ({data.rows.length})</TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {data.totals.shiftCount}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {data.totals.salesCount}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.grossSales)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.averageTicket)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.discountsGranted)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold text-destructive print:text-rose-700">
                      {data.totals.returnsProcessed} ({money(data.totals.returnsTotal)})
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-extrabold">
                      {money(data.totals.netSales)}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {data.totals.voidsCount}
                    </TableCell>
                    <TableCell className="text-end font-mono-numbers font-bold">
                      {money(data.totals.cashVarianceTotal, true)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </CardContent>
        </Card>
      </PosPrintableReportLayout>
    </div>
  )
}
