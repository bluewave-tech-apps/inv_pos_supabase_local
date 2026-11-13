import React, { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { Download, RefreshCw, Users } from 'lucide-react'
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

export const PosEmployeePerformancePanel: React.FC = () => {
  const [branchId, setBranchId] = useState<string>('ALL')
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')

  const { data: options } = useQuery({
    queryKey: ['pos-report-filter-options'],
    queryFn: () => getPosReportFilterOptionsServerFn(),
  })

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['pos-employee-performance', branchId, fromDate, toDate],
    queryFn: () =>
      getPosEmployeePerformanceReportServerFn({
        data: {
          branchId: branchId !== 'ALL' ? branchId : undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
        },
      }),
  })

  const exportMutation = useMutation({
    mutationFn: () =>
      exportPosReportCsvServerFn({
        data: {
          reportType: 'EMPLOYEE_PERFORMANCE',
          branchId: branchId !== 'ALL' ? branchId : undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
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

  const columns = React.useMemo<ColumnDef<PosEmployeePerformanceRow>[]>(
    () => [
      {
        accessorKey: 'employeeName',
        header: 'Cashier',
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.employeeName}</div>
            <div className="font-mono text-xs text-muted-foreground">
              {row.original.employeeCode ?? `#${row.original.employeeId}`}
            </div>
          </div>
        ),
      },
      { accessorKey: 'shiftCount', header: 'Shifts' },
      { accessorKey: 'salesCount', header: 'Sales' },
      {
        accessorKey: 'grossSales',
        header: 'Gross Sales',
        cell: ({ row }) => (
          <span className="font-mono font-semibold">${row.original.grossSales.toFixed(2)}</span>
        ),
      },
      {
        accessorKey: 'averageTicket',
        header: 'Avg Ticket',
        cell: ({ row }) => (
          <span className="font-mono">${row.original.averageTicket.toFixed(2)}</span>
        ),
      },
      {
        accessorKey: 'discountsGranted',
        header: 'Discounts',
        cell: ({ row }) => (
          <span className="font-mono">${row.original.discountsGranted.toFixed(2)}</span>
        ),
      },
      { accessorKey: 'returnsProcessed', header: 'Returns' },
      { accessorKey: 'voidsCount', header: 'Voids' },
      {
        accessorKey: 'cashVarianceTotal',
        header: 'Cash Variance',
        cell: ({ row }) => {
          const v = row.original.cashVarianceTotal
          return (
            <span className={`font-mono ${Math.abs(v) > 0.01 ? 'font-semibold text-destructive' : ''}`}>
              {v >= 0 ? '+' : ''}
              {v.toFixed(2)}
            </span>
          )
        },
      },
    ],
    []
  )

  const table = useReactTable({
    data: data?.rows ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <div className="space-y-6">
      <Card>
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
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              <RefreshCw className={`mr-1.5 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" />
            Cashier Shift, Average Ticket & Variance Leaderboard
          </CardTitle>
          <CardDescription>
            Aggregated across closed register counts, POS invoices, returns, and shifts.
          </CardDescription>
        </CardHeader>
        <CardContent>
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
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

