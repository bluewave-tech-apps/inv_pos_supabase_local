import React, { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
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
  const { t, i18n } = useTranslation('pos')
  const isAr = i18n.language.startsWith('ar')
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
    formatPosMoney(v, currency, { signed, locale: isAr ? 'ar-EG' : 'en-US' })

  const columns = useMemo<ColumnDef<RecentSessionRow>[]>(
    () => [
      {
        accessorKey: 'registerCode',
        header: t('adminCore.dashboard.colRegister'),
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
        header: t('adminCore.dashboard.colCashier'),
      },
      {
        accessorKey: 'status',
        header: t('adminCore.dashboard.colStatus'),
        cell: ({ row }) => (
          <Badge variant={row.original.status === 'OPEN' ? 'default' : 'secondary'}>
            {t(`status.${row.original.status}`, { defaultValue: row.original.status })}
          </Badge>
        ),
      },
      {
        accessorKey: 'expectedCash',
        header: () => <div className="text-end">{t('adminCore.dashboard.colExpectedCash')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">{money(row.original.expectedCash)}</div>
        ),
      },
      {
        accessorKey: 'actualCash',
        header: () => <div className="text-end">{t('adminCore.dashboard.colActualCount')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers">
            {row.original.actualCash !== null ? money(row.original.actualCash) : '—'}
          </div>
        ),
      },
      {
        accessorKey: 'cashVariance',
        header: () => <div className="text-end">{t('adminCore.dashboard.colVariance')}</div>,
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
        header: () => <div className="text-end print:hidden">{t('adminCore.dashboard.colSlip')}</div>,
        cell: ({ row }) => (
          <div className="flex justify-end print:hidden">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setXzSessionId(row.original.registerSessionId)}
            >
              <ReceiptText className="h-3.5 w-3.5 me-1" />
              {row.original.status === 'OPEN' ? 'X' : 'Z'}
            </Button>
          </div>
        ),
      },
    ],
    [currency, t, isAr]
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
      ? t('adminCore.dashboard.allAuthorizedBranches')
      : options?.branches.find((b) => b.id === branchId)?.name ?? branchId

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <Card className="print:hidden">
        <CardContent className="flex flex-wrap items-end justify-between gap-4 pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-52 space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {t('adminCore.dashboard.branchScope')}
              </span>
              <Select value={branchId} onValueChange={setBranchId}>
                <SelectTrigger>
                  <SelectValue placeholder={t('adminCore.dashboard.allAuthorizedBranches')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('adminCore.dashboard.allAuthorizedBranches')}</SelectItem>
                  {(options?.branches ?? []).map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {t('adminCore.dashboard.fromDate')}
              </span>
              <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {t('adminCore.dashboard.toDate')}
              </span>
              <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className={`me-1.5 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
              {t('adminCore.dashboard.refreshKpis')}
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
              <Printer className="me-1.5 h-4 w-4" />
              {t('adminCore.dashboard.printSummary')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <PosPrintableReportLayout
        reportTitle={t('adminCore.dashboard.printableTitle')}
        reportContext={kpis?.reportContext}
        filtersSummary={[
          { label: t('adminCore.dashboard.filterBranch'), value: activeBranchName },
          ...(fromDate ? [{ label: t('adminCore.dashboard.filterFrom'), value: fromDate }] : []),
          ...(toDate ? [{ label: t('adminCore.dashboard.filterTo'), value: toDate }] : []),
        ]}
      >
        {/* Primary KPI Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 print-break-inside-avoid">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">
                {t('adminCore.dashboard.kpiActiveTerminals')}
              </CardTitle>
              <Monitor className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="font-mono-numbers text-2xl font-bold">
                {kpis?.health.activeTerminals ?? 0} / {kpis?.health.totalTerminals ?? 0}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('adminCore.dashboard.kpiTerminalsMeta', {
                  maint: kpis?.health.maintenanceTerminals ?? 0,
                  suspended: kpis?.health.suspendedTerminals ?? 0,
                })}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">
                {t('adminCore.dashboard.kpiOpenShifts')}
              </CardTitle>
              <Activity className="h-4 w-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="font-mono-numbers text-2xl font-bold">
                {kpis?.health.openPosSessions ?? 0}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('adminCore.dashboard.kpiOpenDrawers', {
                  count: kpis?.health.openRegisterSessions ?? 0,
                })}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">
                {t('adminCore.dashboard.kpiNetRevenue')}
              </CardTitle>
              <TrendingUp className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="font-mono-numbers text-2xl font-bold">
                {money(kpis?.salesSummary.netRevenue ?? kpis?.salesSummary.netSales)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('adminCore.dashboard.kpiRevenueMeta', {
                  invoices: kpis?.salesSummary.invoiceCount ?? 0,
                  billed: money(kpis?.salesSummary.netSales),
                  returns: money(kpis?.salesSummary.returnsTotal),
                })}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">
                {t('adminCore.dashboard.kpiAlertsQueue')}
              </CardTitle>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="font-mono-numbers text-2xl font-bold">
                {(kpis?.health.pendingApprovals ?? 0) + (kpis?.health.offlineConflicts ?? 0)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('adminCore.dashboard.kpiAlertsMeta', {
                  approvals: kpis?.health.pendingApprovals ?? 0,
                  conflicts: kpis?.health.offlineConflicts ?? 0,
                })}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Quick Links Bar */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 print:hidden">
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/admin/terminals">
              <Monitor className="me-2 h-4 w-4" /> {t('adminCore.dashboard.quickTerminals')}
            </Link>
          </Button>
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/admin/registers">
              <Wallet className="me-2 h-4 w-4" /> {t('adminCore.dashboard.quickRegisters')}
            </Link>
          </Button>
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/admin/approvals">
              <ShieldCheck className="me-2 h-4 w-4" /> {t('adminCore.dashboard.quickApprovals')}
            </Link>
          </Button>
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/admin/devices">
              <HardDrive className="me-2 h-4 w-4" /> {t('adminCore.dashboard.quickDevices')}
            </Link>
          </Button>
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/admin/settings/general">
              <Settings className="me-2 h-4 w-4" /> {t('adminCore.dashboard.quickSettings')}
            </Link>
          </Button>
          <Button variant="outline" className="justify-start" asChild>
            <Link to="/pos/offline-queue">
              <WifiOff className="me-2 h-4 w-4" /> {t('adminCore.dashboard.quickOfflineQueue')}
            </Link>
          </Button>
        </div>

        {/* Payment Mix & Recent Register Sessions */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="print-break-inside-avoid">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard className="h-4 w-4 text-primary" />
                {t('adminCore.dashboard.paymentMixTitle')}
              </CardTitle>
              <CardDescription>{t('adminCore.dashboard.paymentMixDesc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoading && (
                <div className="text-sm text-muted-foreground">{t('adminCore.dashboard.loadingKpis')}</div>
              )}
              {!isLoading && (!kpis || kpis.paymentMix.length === 0) && (
                <div className="text-sm text-muted-foreground">{t('adminCore.dashboard.noPayments')}</div>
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
                    <BarChart3 className="me-1.5 h-3.5 w-3.5" /> {t('adminCore.dashboard.fullReports')}
                  </Link>
                </Button>
                <Button size="sm" variant="secondary" asChild>
                  <Link to="/pos/admin/employee-performance">
                    <Users className="me-1.5 h-3.5 w-3.5" /> {t('adminCore.dashboard.cashierMetrics')}
                  </Link>
                </Button>
                <Button size="sm" variant="secondary" asChild>
                  <Link to="/pos/admin/audit-logs">
                    <FileText className="me-1.5 h-3.5 w-3.5" /> {t('adminCore.dashboard.auditLogs')}
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2 print:border-0 print:shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                {t('adminCore.dashboard.recentSessionsTitle')}
              </CardTitle>
              <CardDescription>
                {t('adminCore.dashboard.cumulativeVariance')}{' '}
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
                        {t('adminCore.dashboard.emptySessions')}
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
