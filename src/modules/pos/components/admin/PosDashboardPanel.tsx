import React, { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  CreditCard,
  FileText,
  HardDrive,
  Monitor,
  Printer,
  ReceiptText,
  RefreshCw,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
  WifiOff,
} from 'lucide-react'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  getPosDashboardKpisServerFn,
  getPosReportFilterOptionsServerFn,
} from '../../api/pos-reports.api'
import type { PosDashboardKpisDto } from '../../services/pos-reports.service'
import { formatPosMoney } from '../../utils/pos-format'
import { printWithPageSize } from '../../utils/pos-print'
import { PosPrintableReportLayout } from '../reports/PosPrintableReportLayout'
import { RegisterXZReportDialog } from '../reports/RegisterXZReportDialog'

type RecentSessionRow = PosDashboardKpisDto['recentSessions'][number]

export const PosDashboardPanel: React.FC = () => {
  const [branchId, setBranchId] = useState<string>('ALL')
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')
  const [xzSessionId, setXzSessionId] = useState<string | null>(null)

  const { data: options } = useQuery({
    queryKey: ['pos-report-filter-options'],
    queryFn: () => getPosReportFilterOptionsServerFn(),
  })

  const { data: kpis, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['pos-dashboard-kpis', branchId, fromDate, toDate],
    queryFn: () =>
      getPosDashboardKpisServerFn({
        data: {
          branchId: branchId !== 'ALL' ? branchId : undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
        },
      }),
  })

  const currency = kpis?.currency ?? { code: 'USD', symbol: '$', decimalPlaces: 2 }
  const money = (v: number | null | undefined, signed = false) =>
    formatPosMoney(v, currency, { signed, locale: 'en-US' })

  const columns = useMemo<ColumnDef<RecentSessionRow>[]>(
    () => [
      {
        accessorKey: 'registerCode',
        header: 'Register',
        cell: ({ row }) => (
          <div>
            <div className="font-mono-numbers text-xs font-semibold">{row.original.registerCode}</div>
            <div className="text-xs text-muted-foreground print:text-slate-600">
              {row.original.registerName}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'openedByName',
        header: 'Cashier',
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge variant={row.original.status === 'OPEN' ? 'default' : 'secondary'}>
            {row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: 'expectedCash',
        header: () => <div className="text-end">Expected Cash</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.expectedCash)}</div>
        ),
      },
      {
        accessorKey: 'actualCash',
        header: () => <div className="text-end">Actual Count</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">
            {row.original.actualCash !== null ? money(row.original.actualCash) : '—'}
          </div>
        ),
      },
      {
        accessorKey: 'cashVariance',
        header: () => <div className="text-end">Variance</div>,
        cell: ({ row }) => {
          const v = row.original.cashVariance
          if (v === null) return <div className="text-end text-muted-foreground">—</div>
          const cls =
            Math.abs(v) < 0.01
              ? 'text-emerald-600'
              : v < 0
                ? 'font-semibold text-destructive print:text-rose-700'
                : 'font-semibold text-amber-600'
          return <div className={`text-end font-mono-numbers ${cls}`}>{money(v, true)}</div>
        },
      },
      {
        id: 'xz',
        header: () => <div className="text-end print:hidden">Slip</div>,
        cell: ({ row }) => (
          <div className="flex justify-end print:hidden">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setXzSessionId(row.original.registerSessionId)}
            >
              <ReceiptText className="h-3.5 w-3.5 mr-1" />
              {row.original.status === 'OPEN' ? 'X' : 'Z'}
            </Button>
          </div>
        ),
      },
    ],
    [currency]
  )

  const table = useReactTable({
    data: kpis?.recentSessions ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const maxMixAmount =
    kpis && kpis.paymentMix.length > 0 ? Math.max(...kpis.paymentMix.map((p) => p.amount), 1) : 1

  const activeBranchName =
    branchId === 'ALL'
      ? 'All Authorized Branches'
      : options?.branches.find((b) => b.id === branchId)?.name ?? branchId

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <Card className="print:hidden">
        <CardContent className="flex flex-wrap items-end justify-between gap-4 pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-52 space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Branch Scope</span>
              <Select value={branchId} onValueChange={setBranchId}>
                <SelectTrigger>
                  <SelectValue placeholder="All Authorized Branches" />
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
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">From Date</span>
              <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">To Date</span>
              <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className={`mr-1.5 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh KPIs
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                printWithPageSize(
                  'A4_LANDSCAPE',
                  `POS-Executive-Summary-${new Date().toISOString().slice(0, 10)}`
                )
              }
            >
              <Printer className="mr-1.5 h-4 w-4" />
              Print Summary
            </Button>
          </div>
        </CardContent>
      </Card>

      <PosPrintableReportLayout
        reportTitle="POS Executive Operations Summary"
        reportContext={kpis?.reportContext}
        filtersSummary={[
          { label: 'Branch', value: activeBranchName },
          ...(fromDate ? [{ label: 'From', value: fromDate }] : []),
          ...(toDate ? [{ label: 'To', value: toDate }] : []),
        ]}
      >
        {/* Primary KPI Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 print-break-inside-avoid">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Active Terminals</CardTitle>
              <Monitor className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="font-mono-numbers text-2xl font-bold">
                {kpis?.health.activeTerminals ?? 0} / {kpis?.health.totalTerminals ?? 0}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Maint: {kpis?.health.maintenanceTerminals ?? 0} &middot; Suspended:{' '}
                {kpis?.health.suspendedTerminals ?? 0}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Open Shifts & Registers</CardTitle>
              <Activity className="h-4 w-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="font-mono-numbers text-2xl font-bold">
                {kpis?.health.openPosSessions ?? 0}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Open cash drawers: {kpis?.health.openRegisterSessions ?? 0}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">POS Net Revenue</CardTitle>
              <TrendingUp className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="font-mono-numbers text-2xl font-bold">
                {money(kpis?.salesSummary.netRevenue ?? kpis?.salesSummary.netSales)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {kpis?.salesSummary.invoiceCount ?? 0} inv ({money(kpis?.salesSummary.netSales)} billed) &middot;
                Returns: {money(kpis?.salesSummary.returnsTotal)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Alerts & Queue</CardTitle>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="font-mono-numbers text-2xl font-bold">
                {(kpis?.health.pendingApprovals ?? 0) + (kpis?.health.offlineConflicts ?? 0)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Approvals: {kpis?.health.pendingApprovals ?? 0} &middot; Conflicts:{' '}
                {kpis?.health.offlineConflicts ?? 0}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Quick Links Bar */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 print:hidden">
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/admin/terminals">
              <Monitor className="mr-2 h-4 w-4" /> Terminals
            </Link>
          </Button>
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/admin/registers">
              <Wallet className="mr-2 h-4 w-4" /> Registers
            </Link>
          </Button>
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/admin/approvals">
              <ShieldCheck className="mr-2 h-4 w-4" /> Approvals
            </Link>
          </Button>
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/admin/devices">
              <HardDrive className="mr-2 h-4 w-4" /> Devices
            </Link>
          </Button>
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/admin/settings/general">
              <Settings className="mr-2 h-4 w-4" /> Settings
            </Link>
          </Button>
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/offline-queue">
              <WifiOff className="mr-2 h-4 w-4" /> Offline Queue
            </Link>
          </Button>
        </div>

        {/* Payment Mix & Recent Register Sessions */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="print-break-inside-avoid">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard className="h-4 w-4 text-primary" />
                Tender Payment Mix
              </CardTitle>
              <CardDescription>Share across posted POS invoices</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoading && <div className="text-sm text-muted-foreground">Loading KPIs...</div>}
              {!isLoading && (!kpis || kpis.paymentMix.length === 0) && (
                <div className="text-sm text-muted-foreground">No posted POS payments yet.</div>
              )}
              {(kpis?.paymentMix ?? []).map((item) => {
                const pct = Math.min(100, Math.round((item.amount / maxMixAmount) * 100))
                return (
                  <div key={item.paymentMethod} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">
                        {item.paymentMethod} ({item.count})
                      </span>
                      <span className="font-mono-numbers font-semibold">{money(item.amount)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary print:bg-slate-800"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
              <div className="flex flex-wrap gap-2 pt-2 print:hidden">
                <Button size="sm" variant="secondary" asChild>
                  <Link to="/pos/admin/reports">
                    <BarChart3 className="mr-1.5 h-3.5 w-3.5" /> Full Reports
                  </Link>
                </Button>
                <Button size="sm" variant="secondary" asChild>
                  <Link to="/pos/admin/employee-performance">
                    <Users className="mr-1.5 h-3.5 w-3.5" /> Cashier Metrics
                  </Link>
                </Button>
                <Button size="sm" variant="secondary" asChild>
                  <Link to="/pos/admin/audit-logs">
                    <FileText className="mr-1.5 h-3.5 w-3.5" /> Audit Logs
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2 print:border-0 print:shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                Recent Cash Register Sessions
              </CardTitle>
              <CardDescription>
                Cumulative net variance (all sessions in scope):{' '}
                <span className="font-mono-numbers font-semibold">
                  {money(kpis?.salesSummary.cashVarianceTotal, true)}
                </span>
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
                        No cash register sessions found in selected scope.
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
      </PosPrintableReportLayout>

      <RegisterXZReportDialog
        registerSessionId={xzSessionId}
        open={Boolean(xzSessionId)}
        onOpenChange={(open) => !open && setXzSessionId(null)}
      />
    </div>
  )
}
