import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { Users, CalendarClock, AlertOctagon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type ShiftsSubView = 'active' | 'upcoming' | 'exceptions' | 'attendance' | 'reconciliation'

export function ShiftsTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, dateFrom, dateTo, search, page, pageSize, setPage } =
    useDashboardFilterStore()
  const [subView, setSubView] = useState<ShiftsSubView>('active')

  const canView = authMeta.permissions['dashboard.shifts.view']
  const canActive = authMeta.permissions['dashboard.shifts.active.view']
  const canSchedule = authMeta.permissions['dashboard.shifts.schedule.view']
  const canAttendance = authMeta.permissions['dashboard.shifts.attendance.view']
  const canExceptions = authMeta.permissions['dashboard.shifts.exceptions.view']
  const canReconciliation = authMeta.permissions['dashboard.shifts.reconciliation.view']
  const canCashVar = authMeta.permissions['dashboard.pos.cash_variance.view']

  const filters = {
    branch_id: branchId || undefined,
    warehouse_id: warehouseId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    search: search || undefined,
    page,
    page_size: pageSize,
  }

  const summaryQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'shifts', 'summary'],
    '/api/dashboard/shifts/summary',
    filters,
    canView,
  )

  const cfg: Record<ShiftsSubView, { path: string; perm: boolean }> = {
    active: { path: '/api/dashboard/shifts/active', perm: canActive },
    upcoming: { path: '/api/dashboard/shifts/upcoming', perm: canSchedule },
    exceptions: { path: '/api/dashboard/shifts/exceptions', perm: canExceptions },
    attendance: { path: '/api/dashboard/shifts/attendance', perm: canAttendance },
    reconciliation: { path: '/api/dashboard/shifts/reconciliation', perm: canReconciliation },
  }
  const activeCfg = cfg[subView]

  const listQ = useDashboardQuery<{ items?: Array<Record<string, any>> } | Array<Record<string, any>>>(
    ['dashboard', 'shifts', subView],
    activeCfg.path,
    filters,
    canView && activeCfg.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, any>, unknown>[]>(() => {
    if (subView === 'upcoming') {
      return [
        { accessorKey: 'title', header: isRtl ? 'الحدث / الوردية' : 'Scheduled Shift' },
        { accessorKey: 'event_date', header: isRtl ? 'التاريخ' : 'Date' },
        { accessorKey: 'event_type', header: isRtl ? 'النوع' : 'Type' },
      ]
    }
    if (subView === 'attendance') {
      return [
        { accessorKey: 'employee_name', header: isRtl ? 'الموظف' : 'Employee' },
        { accessorKey: 'shifts_count', header: isRtl ? 'عدد الورديات' : 'Shifts Logged' },
        { accessorKey: 'total_minutes_worked', header: isRtl ? 'الدقائق الفعلية' : 'Minutes Worked' },
      ]
    }
    const cols: ColumnDef<Record<string, any>, unknown>[] = [
      { accessorKey: 'employee_name', header: isRtl ? 'الموظف' : 'Employee' },
      {
        accessorKey: 'status',
        header: isRtl ? 'الحالة' : 'Status',
        cell: ({ row }) => (
          <AirtableBadge variant="teal">
            {String(row.original.status ?? '')}
          </AirtableBadge>
        ),
      },
      { accessorKey: 'started_at', header: isRtl ? 'البداية' : 'Started At' },
      { accessorKey: 'ended_at', header: isRtl ? 'النهاية' : 'Ended At' },
    ]
    if (subView === 'reconciliation' && canReconciliation && canCashVar) {
      cols.push({
        accessorKey: 'cash_variance',
        header: isRtl ? 'فرق النقدية' : 'Cash Variance',
        cell: ({ row }) => row.original.cash_variance ?? '—',
      })
    }
    return cols
  }, [subView, canReconciliation, canCashVar, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.shifts.view" />
  }

  const s = summaryQ.data?.data ?? {}
  const rows = Array.isArray(listQ.data?.data)
    ? listQ.data!.data
    : (listQ.data?.data?.items ?? [])

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label={isRtl ? 'ورديات نشطة الآن' : 'Active Shifts'}
          value={Number(s.active_shifts_count ?? 0)}
          icon={<Users className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'ورديات مجدولة قادمة' : 'Upcoming Scheduled'}
          value={Number(s.upcoming_shifts_count ?? 0)}
          icon={<CalendarClock className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'استثناءات الورديات' : 'Shift Exceptions'}
          value={Number(s.exception_shifts_count ?? 0)}
          icon={<AlertOctagon className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {canActive && (
          <Button size="sm" variant={subView === 'active' ? 'default' : 'outline'} onClick={() => setSubView('active')}>
            {isRtl ? 'النشطة' : 'Active'}
          </Button>
        )}
        {canSchedule && (
          <Button size="sm" variant={subView === 'upcoming' ? 'default' : 'outline'} onClick={() => setSubView('upcoming')}>
            {isRtl ? 'المجدولة' : 'Upcoming'}
          </Button>
        )}
        {canAttendance && (
          <Button size="sm" variant={subView === 'attendance' ? 'default' : 'outline'} onClick={() => setSubView('attendance')}>
            {isRtl ? 'الحضور' : 'Attendance'}
          </Button>
        )}
        {canExceptions && (
          <Button size="sm" variant={subView === 'exceptions' ? 'default' : 'outline'} onClick={() => setSubView('exceptions')}>
            {isRtl ? 'الاستثناءات' : 'Exceptions'}
          </Button>
        )}
        {canReconciliation && (
          <Button size="sm" variant={subView === 'reconciliation' ? 'default' : 'outline'} onClick={() => setSubView('reconciliation')}>
            {isRtl ? 'التسوية' : 'Reconciliation'}
          </Button>
        )}
      </div>

      {activeCfg.perm ? (
        <DashboardDataTable
          columns={columns}
          data={rows}
          isLoading={listQ.isLoading}
          pagination={listQ.data?.pagination}
          onPageChange={setPage}
        />
      ) : (
        <DashboardDeniedCard permission="dashboard.shifts.active.view" />
      )}
    </div>
  )
}
