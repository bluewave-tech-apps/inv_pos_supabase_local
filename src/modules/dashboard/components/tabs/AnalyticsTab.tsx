import { TrendingUp, Gauge, Target, CreditCard, GitCompareArrows } from 'lucide-react'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

export function AnalyticsTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, dateFrom, dateTo } = useDashboardFilterStore()
  const filters = {
    branch_id: branchId || undefined,
    warehouse_id: warehouseId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  }

  const canView = authMeta.permissions['dashboard.analytics.view']
  const canInv = authMeta.permissions['dashboard.analytics.inventory.view']
  const canAcc = authMeta.permissions['dashboard.analytics.stock_accuracy.view']
  const canSales = authMeta.permissions['dashboard.analytics.sales.view']
  const canFin = authMeta.permissions['dashboard.analytics.financial.view']

  const doiQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'analytics', 'days-of-inventory'],
    '/api/dashboard/analytics/days-of-inventory',
    filters,
    canView && canInv,
  )
  const accQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'analytics', 'stock-accuracy'],
    '/api/dashboard/analytics/stock-accuracy',
    filters,
    canView && canAcc,
  )
  const turnoverQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'analytics', 'inventory-turnover'],
    '/api/dashboard/analytics/inventory-turnover',
    filters,
    canView && canInv && canFin,
  )
  const salesBranchQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'analytics', 'sales-by-branch'],
    '/api/dashboard/analytics/sales-by-branch',
    filters,
    canView && canSales && canFin,
  )
  const paymentMixQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'analytics', 'payment-mix'],
    '/api/dashboard/analytics/payment-mix',
    filters,
    canView && canSales && canFin,
  )
  const transferLeadQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'analytics', 'transfer-lead-time'],
    '/api/dashboard/analytics/transfer-lead-time',
    filters,
    canView && canInv,
  )

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.analytics.view" />
  }

  const doi = doiQ.data?.data ?? {}
  const acc = accQ.data?.data ?? {}
  const turnover = turnoverQ.data?.data ?? {}
  const salesBranch = salesBranchQ.data?.data ?? {}
  const paymentMix = paymentMixQ.data?.data ?? {}
  const transferLead = transferLeadQ.data?.data ?? {}

  const branches = (salesBranch.branches ?? []) as Array<Record<string, any>>
  const methods = (paymentMix.methods ?? []) as Array<Record<string, any>>

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {canInv && (
          <MetricCard
            label={isRtl ? 'أيام تغطية المخزون' : 'Days of Inventory'}
            value={doi.daysOfInventory ?? (doi.coverageStatus === 'NO_CONSUMPTION' ? 'No Consumption' : '—')}
            icon={<Gauge className="h-4 w-4" />}
          />
        )}
        {canAcc && (
          <MetricCard
            label={isRtl ? 'دقة الجرد المخزني' : 'Stock Accuracy %'}
            value={acc.accuracyPercent !== null && acc.accuracyPercent !== undefined ? `${acc.accuracyPercent}%` : 'No Data'}
            icon={<Target className="h-4 w-4" />}
          />
        )}
        {canInv && canFin && (
          <MetricCard
            label={isRtl ? 'معدل دوران المخزون' : 'Inventory Turnover'}
            value={turnover.turnoverRatio ?? '—'}
            icon={<TrendingUp className="h-4 w-4" />}
          />
        )}
        {canInv && (
          <MetricCard
            label={isRtl ? 'متوسط زمن التحويل (ساعة)' : 'Avg Transfer Cycle (hrs)'}
            value={transferLead.summary?.avgTotalCycleHours ?? '—'}
            icon={<GitCompareArrows className="h-4 w-4" />}
          />
        )}
      </div>

      {canSales && canFin && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <TrendingUp className="h-4 w-4 text-amber-400" />
                {isRtl ? 'صافي المبيعات حسب الفرع' : 'Net Sales by Branch'}
              </CardTitle>
              <AirtableBadge variant="slate">
                {String(salesBranch.currencyCode ?? '')}{' '}
                {salesBranch.currencyConversionStatus === 'PARTIAL_UNCONVERTED'
                  ? '(Multi-Currency)'
                  : ''}
              </AirtableBadge>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {branches.length === 0 ? (
                <p className="text-muted-foreground">
                  {isRtl ? 'لا توجد مبيعات مرحلة في هذه الفترة.' : 'No posted sales in period.'}
                </p>
              ) : (
                branches.map((b) => (
                  <div
                    key={String(b.branchId)}
                    className="flex items-center justify-between rounded-lg border border-[#222d42] bg-[#0b0e14]/70 px-3 py-2"
                  >
                    <div>
                      <div className="font-medium text-foreground">{String(b.branchName)}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {b.invoiceCount} {isRtl ? 'فاتورة' : 'invoices'}
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-foreground">
                      {b.netSalesAmount ??
                        (b.byCurrency as Array<Record<string, any>> | undefined)
                          ?.map((c) => `${c.rawTotal} ${c.currencyCode}`)
                          .join(' + ') ??
                        '—'}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <CreditCard className="h-4 w-4 text-teal-400" />
                {isRtl ? 'توزيع وسائل الدفع' : 'Payment Method Mix'}
              </CardTitle>
              <AirtableBadge variant="blue">
                {String(paymentMix.currencyCode ?? '')}
              </AirtableBadge>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {methods.length === 0 ? (
                <p className="text-muted-foreground">
                  {isRtl ? 'لا توجد مدفوعات مكتملة في هذه الفترة.' : 'No completed payments in period.'}
                </p>
              ) : (
                methods.map((m) => (
                  <div
                    key={String(m.paymentMethod)}
                    className="flex items-center justify-between rounded-lg border border-[#222d42] bg-[#0b0e14]/70 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <AirtableBadge variant="slate">{String(m.paymentMethod)}</AirtableBadge>
                      <span className="text-muted-foreground">
                        {m.transactionCount} tx
                      </span>
                    </div>
                    <div className="font-mono font-semibold text-foreground">
                      {m.totalAmount ?? '—'}{' '}
                      {m.sharePercent ? `(${m.sharePercent}%)` : ''}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
