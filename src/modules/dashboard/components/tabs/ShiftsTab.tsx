import type { ColumnDef } from '@tanstack/react-table'
import { AlertOctagon, CalendarClock, CheckCircle2, Users } from 'lucide-react'
import { useMemo } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { extractDashboardRows, useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  DashboardAuthorizationMetadata,
  EmployeeShiftDTO,
  ShiftAttendanceResponseDTO,
  ShiftReconciliationRowDTO,
  ShiftsSummaryDTO,
  UpcomingShiftEventDTO,
} from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type ShiftsSubView =
  | 'active'
  | 'upcoming'
  | 'completed'
  | 'exceptions'
  | 'attendance'
  | 'reconciliation'

export function ShiftsTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
  const { isRtl } = useLanguage()
  const {
    branchId,
    warehouseId,
    dateFrom,
    dateTo,
    search,
    page,
    pageSize,
    activeSubView,
    setActiveSubView,
    setPage,
  } = useDashboardFilterStore()

  const canView = authMeta.permissions['dashboard.shifts.view']
  const canActive = authMeta.permissions['dashboard.shifts.active.view']
  const canSchedule = authMeta.permissions['dashboard.shifts.schedule.view']
  const canAttendance = authMeta.permissions['dashboard.shifts.attendance.view']
  const canExceptions = authMeta.permissions['dashboard.shifts.exceptions.view']
  const canReconciliation = authMeta.permissions['dashboard.shifts.reconciliation.view']
  const canSales = authMeta.permissions['dashboard.pos.sales.view']
  const canCashVar = authMeta.permissions['dashboard.pos.cash_variance.view']

  const subViewConfigs: Array<{
    key: ShiftsSubView
    path: string
    perm: boolean
    en: string
    ar: string
  }> = useMemo(
    () => [
      {
        key: 'active',
        path: '/api/dashboard/shifts/active',
        perm: canActive,
        en: 'Active',
        ar: 'النشطة',
      },
      {
        key: 'upcoming',
        path: '/api/dashboard/shifts/upcoming',
        perm: canSchedule,
        en: 'Upcoming',
        ar: 'المجدولة',
      },
      {
        key: 'completed',
        path: '/api/dashboard/shifts/completed',
        perm: canActive,
        en: 'Completed',
        ar: 'المكتملة',
      },
      {
        key: 'exceptions',
        path: '/api/dashboard/shifts/exceptions',
        perm: canExceptions,
        en: 'Exceptions',
        ar: 'الاستثناءات',
      },
      {
        key: 'attendance',
        path: '/api/dashboard/shifts/attendance',
        perm: canAttendance,
        en: 'Attendance',
        ar: 'الحضور',
      },
      {
        key: 'reconciliation',
        path: '/api/dashboard/shifts/reconciliation',
        perm: canReconciliation,
        en: 'Reconciliation',
        ar: 'التسوية',
      },
    ],
    [canActive, canSchedule, canExceptions, canAttendance, canReconciliation],
  )

  const resolvedSubView = useMemo(() => {
    const requested = subViewConfigs.find((c) => c.key === activeSubView)
    if (requested?.perm) return requested
    return subViewConfigs.find((c) => c.perm) ?? subViewConfigs[0]
  }, [subViewConfigs, activeSubView])

  const filters = {
    branch_id: branchId || undefined,
    warehouse_id: warehouseId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    search: search || undefined,
    page,
    page_size: pageSize,
  }

  const summaryQ = useDashboardQuery<ShiftsSummaryDTO>(
    ['dashboard', 'shifts', 'summary'],
    '/api/dashboard/shifts/summary',
    { branch_id: branchId || undefined, warehouse_id: warehouseId || undefined },
    canView,
  )

  const listQ = useDashboardQuery<
    | EmployeeShiftDTO[]
    | UpcomingShiftEventDTO[]
    | ShiftAttendanceResponseDTO
    | ShiftReconciliationRowDTO[]
  >(
    ['dashboard', 'shifts', resolvedSubView.key],
    resolvedSubView.path,
    filters,
    canView && resolvedSubView.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, unknown>, unknown>[]>(() => {
    if (resolvedSubView.key === 'upcoming') {
      return [
        { accessorKey: 'title', header: isRtl ? 'الوردية المجدولة' : 'Scheduled Shift' },
        { accessorKey: 'store_name', header: isRtl ? 'المتجر' : 'Store' },
        { accessorKey: 'branch_name', header: isRtl ? 'الفرع' : 'Branch' },
        {
          accessorKey: 'start',
          header: isRtl ? 'البداية' : 'Start',
          cell: ({ row }) =>
            row.original.start ? new Date(String(row.original.start)).toLocaleString() : '—',
        },
        {
          accessorKey: 'end',
          header: isRtl ? 'النهاية' : 'End',
          cell: ({ row }) =>
            row.original.end ? new Date(String(row.original.end)).toLocaleString() : '—',
        },
        { accessorKey: 'status', header: isRtl ? 'الحالة' : 'Status' },
      ]
    }
    if (resolvedSubView.key === 'attendance') {
      return [
        { accessorKey: 'employee_name', header: isRtl ? 'الموظف' : 'Employee' },
        { accessorKey: 'total_shifts', header: isRtl ? 'إجمالي الورديات' : 'Total Shifts' },
        { accessorKey: 'active_shifts', header: isRtl ? 'النشطة' : 'Active' },
        { accessorKey: 'handed_over_shifts', header: isRtl ? 'مسلمة' : 'Handed Over' },
        { accessorKey: 'ended_shifts', header: isRtl ? 'منتهية' : 'Ended' },
        { accessorKey: 'force_ended_shifts', header: isRtl ? 'إنهاء إجباري' : 'Force Ended' },
        {
          accessorKey: 'total_duration_minutes',
          header: isRtl ? 'الدقائق الفعلية' : 'Minutes Worked',
        },
      ]
    }
    if (resolvedSubView.key === 'reconciliation') {
      const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
        { accessorKey: 'employee_name', header: isRtl ? 'الموظف' : 'Employee' },
        {
          accessorKey: 'shift_status',
          header: isRtl ? 'حالة الوردية' : 'Shift Status',
          cell: ({ row }) => (
            <AirtableBadge variant="teal">{String(row.original.shift_status ?? '')}</AirtableBadge>
          ),
        },
        {
          accessorKey: 'register_session_status',
          header: isRtl ? 'حالة الدرج' : 'Register Status',
          cell: ({ row }) => String(row.original.register_session_status ?? '—'),
        },
        {
          accessorKey: 'started_at',
          header: isRtl ? 'البداية' : 'Started At',
          cell: ({ row }) =>
            row.original.started_at
              ? new Date(String(row.original.started_at)).toLocaleString()
              : '—',
        },
      ]
      if (canCashVar) {
        cols.push(
          {
            accessorKey: 'expected_closing_cash',
            header: isRtl ? 'النقد المتوقع' : 'Expected',
            cell: ({ row }) => String(row.original.expected_closing_cash ?? '—'),
          },
          {
            accessorKey: 'actual_closing_cash',
            header: isRtl ? 'النقد الفعلي' : 'Actual',
            cell: ({ row }) => String(row.original.actual_closing_cash ?? '—'),
          },
          {
            accessorKey: 'cash_variance',
            header: isRtl ? 'فرق النقدية' : 'Cash Variance',
            cell: ({ row }) => String(row.original.cash_variance ?? '—'),
          },
        )
      }
      return cols
    }

    const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
      { accessorKey: 'employee_name', header: isRtl ? 'الموظف' : 'Employee' },
      { accessorKey: 'terminal_id', header: isRtl ? 'نقطة البيع' : 'Terminal' },
      {
        accessorKey: 'shift_status',
        header: isRtl ? 'الحالة' : 'Shift Status',
        cell: ({ row }) => (
          <AirtableBadge variant="teal">{String(row.original.shift_status ?? '')}</AirtableBadge>
        ),
      },
      {
        accessorKey: 'started_at',
        header: isRtl ? 'البداية' : 'Started At',
        cell: ({ row }) =>
          row.original.started_at
            ? new Date(String(row.original.started_at)).toLocaleString()
            : '—',
      },
      {
        accessorKey: 'ended_at',
        header: isRtl ? 'النهاية' : 'Ended At',
        cell: ({ row }) =>
          row.original.ended_at ? new Date(String(row.original.ended_at)).toLocaleString() : '—',
      },
      { accessorKey: 'sales_count', header: isRtl ? 'الفواتير' : 'Sales Cnt' },
    ]
    if (canSales) {
      cols.push({
        accessorKey: 'sales_total',
        header: isRtl ? 'إجمالي المبيعات' : 'Sales Total',
        cell: ({ row }) => String(row.original.sales_total ?? '—'),
      })
    }
    return cols
  }, [resolvedSubView.key, canCashVar, canSales, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.shifts.view" />
  }

  const s = summaryQ.data?.data
  const rawData = listQ.data?.data
  const attendanceNote =
    resolvedSubView.key === 'attendance' &&
    rawData &&
    !Array.isArray(rawData) &&
    'data_source_note' in rawData
      ? (rawData as ShiftAttendanceResponseDTO).data_source_note
      : null

  const rows = extractDashboardRows<Record<string, unknown>>(rawData)

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={isRtl ? 'ورديات نشطة الآن' : 'Active Shifts'}
          value={s ? s.active_shifts.toLocaleString() : '—'}
          icon={<Users className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'ورديات مجدولة قادمة' : 'Upcoming Scheduled'}
          value={s ? s.upcoming_scheduled.toLocaleString() : '—'}
          icon={<CalendarClock className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'مكتملة / مسلمة' : 'Ended / Handed Over'}
          value={s ? `${s.ended_shifts} / ${s.handed_over_shifts}` : '—'}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'إنهاء إجباري' : 'Force-Ended Exceptions'}
          value={s ? s.force_ended_shifts.toLocaleString() : '—'}
          icon={<AlertOctagon className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {subViewConfigs
          .filter((c) => c.perm)
          .map((c) => (
            <Button
              key={c.key}
              size="sm"
              variant={resolvedSubView.key === c.key ? 'default' : 'outline'}
              onClick={() => setActiveSubView(c.key)}
            >
              {isRtl ? c.ar : c.en}
            </Button>
          ))}
      </div>

      {attendanceNote && (
        <div className="rounded-lg border border-border bg-card/60 px-3.5 py-2 text-[11px] text-muted-foreground">
          {attendanceNote}
        </div>
      )}

      {resolvedSubView.perm ? (
        <DashboardDataTable
          columns={columns}
          data={rows}
          isLoading={listQ.isLoading}
          isFetching={listQ.isFetching}
          error={listQ.error}
          onRetry={() => void listQ.refetch()}
          pagination={listQ.data?.pagination}
          onPageChange={setPage}
        />
      ) : (
        <DashboardDeniedCard permission="dashboard.shifts.active.view" />
      )}
    </div>
  )
}
