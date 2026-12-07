import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  PackageSearch,
  Plus,
  Settings,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { useRefundDashboardSummary } from '../../api/useRefunds'

export function RefundDashboardPage() {
  const { t, i18n } = useTranslation('refunds')
  const isAr = i18n.language === 'ar'
  const { hasPermission: can } = useAuthorization()

  const [branchId, setBranchId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const { data: summary, isLoading, error } = useRefundDashboardSummary({
    branchId: branchId.trim() || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  })

  const fmtCurrency = (val: string | number) =>
    new Intl.NumberFormat(isAr ? 'ar-SA' : 'en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(val) || 0)

  const canCreate = can('refunds.request.create') || can('refunds.create')
  const canReports = can('refunds.reports.view') || can('refunds.view_reports')
  const canConfig =
    can('refunds.config.manage_reasons') || can('refunds.config.manage_policies')

  return (
    <div className="space-y-6 p-6" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t('nav.dashboard', 'Refunds Dashboard')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/refunds/list">
              <FileText className="h-4 w-4 me-1.5" />
              {t('nav.requests', 'Refund Requests')}
            </Link>
          </Button>
          {canReports && (
            <Button asChild variant="outline" size="sm">
              <Link to="/refunds/reports">
                <BarChart3 className="h-4 w-4 me-1.5" />
                {t('nav.reports', 'Refund Reports')}
              </Link>
            </Button>
          )}
          {canConfig && (
            <Button asChild variant="outline" size="sm">
              <Link to="/refunds/config">
                <Settings className="h-4 w-4 me-1.5" />
                {t('nav.config', 'Configuration')}
              </Link>
            </Button>
          )}
          {canCreate && (
            <Button asChild size="sm">
              <Link to="/refunds/new">
                <Plus className="h-4 w-4 me-1.5" />
                {t('actions.createRefund', 'New Refund')}
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Multi-Filter Bar */}
      <Card>
        <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <Label className="text-xs">{t('dashboard.branchId', 'Branch ID')}</Label>
            <Input
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              placeholder={t('dashboard.allAuthorizedBranches', 'All authorized branches')}
            />
          </div>
          <div>
            <Label className="text-xs">{t('dashboard.dateFrom', 'Date From')}</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">{t('dashboard.dateTo', 'Date To')}</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {isLoading && (
        <div className="py-10 text-center text-sm text-muted-foreground">
          {t('dashboard.loadingAnalytics', 'Loading refund analytics...')}
        </div>
      )}

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error instanceof Error ? error.message : t('dashboard.loadFailed', 'Failed to load dashboard')}
        </div>
      )}

      {summary && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  {t('dashboard.totalRefundsToday', 'Refunds Today')}
                </CardTitle>
                <CreditCard className="h-4 w-4 text-emerald-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono">
                  {fmtCurrency(summary.totalRefundsToday)}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {t('dashboard.totalRefundsMonth', 'This Month')}:{' '}
                  <span className="font-mono">{fmtCurrency(summary.totalRefundsMonth)}</span>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  {t('dashboard.refundRate', 'Refund Rate %')}
                </CardTitle>
                <CheckCircle2 className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono">{summary.refundRatePercent}%</div>
                <p className="text-xs text-muted-foreground mt-1">
                  {t('dashboard.refundCount', 'Requests')}: {summary.refundCount}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  {t('dashboard.pendingApprovals', 'Pending Approvals')}
                </CardTitle>
                <Clock className="h-4 w-4 text-amber-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono text-amber-600">
                  {summary.pendingApprovals}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {t('dashboard.pendingInspections', 'Pending Inspections')}:{' '}
                  {summary.pendingInspections}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  {t('dashboard.failedPayments', 'Failed Payments')}
                </CardTitle>
                <AlertTriangle className="h-4 w-4 text-rose-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono text-rose-600">
                  {summary.failedPayments}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  <PackageSearch className="inline h-3.5 w-3.5 me-1" />
                  {t('dashboard.settledTotal', 'Settled Total:')}{' '}
                  <span className="font-mono">{fmtCurrency(summary.totalSettledAmount)}</span>
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Breakdown Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t('dashboard.byBranch', 'Refunds by Branch')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {summary.byBranch.length === 0 ? (
                  <p className="text-xs text-muted-foreground">—</p>
                ) : (
                  summary.byBranch.map((b) => (
                    <div key={b.branchId} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium">
                          {b.branchName} ({b.count})
                        </span>
                        <span className="font-mono">{fmtCurrency(b.amount)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-primary"
                          style={{
                            width: `${Math.min(100, Math.max(8, (Number(b.amount) / Math.max(1, Number(summary.totalSettledAmount) || Number(b.amount))) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t('dashboard.byMethod', 'Refunds by Payment Method')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {summary.byMethod.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t('dashboard.noSettledPayouts', 'No settled payouts in range')}
                  </p>
                ) : (
                  summary.byMethod.map((m) => (
                    <div
                      key={m.paymentMethod}
                      className="flex items-center justify-between border-b pb-2 text-xs last:border-0"
                    >
                      <span className="font-medium">
                        {t(`paymentMethods.${m.paymentMethod}`, m.paymentMethod)} ({m.count})
                      </span>
                      <span className="font-mono font-semibold">{fmtCurrency(m.amount)}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t('dashboard.byReason', 'Top Refund Reasons')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {summary.byReason.map((r) => (
                  <div
                    key={r.reasonCode}
                    className="flex items-center justify-between border-b pb-2 text-xs last:border-0"
                  >
                    <span>
                      {isAr ? r.reasonNameAr : r.reasonNameEn} ({r.count})
                    </span>
                    <span className="font-mono">{fmtCurrency(r.amount)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t('dashboard.byStatus', 'Status Distribution')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {summary.byStatus.map((s) => (
                  <div
                    key={s.status}
                    className="flex items-center justify-between border-b pb-2 text-xs last:border-0"
                  >
                    <span>
                      {t(`statuses.${s.status}`, s.status)} ({s.count})
                    </span>
                    <span className="font-mono">{fmtCurrency(s.amount)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
