import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Shield, Loader2, ArrowRight } from 'lucide-react'
import { getSecurityDashboardMetricsServerFn } from '@/modules/rbac/api/dashboard.server'
import { SecurityDashboardCards } from '@/modules/rbac/components/SecurityDashboardCards'
import { SecurityAuditLogTable } from '@/modules/rbac/components/SecurityAuditLogTable'

export const Route = createFileRoute('/settings/security/')({
  component: SecurityDashboardPage,
})

function SecurityDashboardPage() {
  const { t } = useTranslation()
  const { data: metrics, isLoading, error } = useQuery({
    queryKey: ['security', 'dashboard-metrics'],
    queryFn: () => getSecurityDashboardMetricsServerFn(),
  })

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 shadow-lg shadow-amber-500/5">
              <Shield className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-black text-white tracking-tight">
              {t('security.title')}
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {t('security.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={'/settings/security/role-matrix' as any}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors"
          >
            {t('security.permissionMatrixBtn')}
          </Link>
          <Link
            to={'/settings/security/audit-logs' as any}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs border border-slate-700 transition-colors"
          >
            {t('security.auditTrailBtn')}
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-24 text-slate-500 text-xs gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          {t('security.loadingMetrics')}
        </div>
      ) : error || !metrics ? (
        <div className="p-6 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-400 text-xs">
          {t('security.failedMetrics')}
        </div>
      ) : (
        <>
          <SecurityDashboardCards metrics={metrics} />

          {/* Recent Audit Events Section */}
          <div className="space-y-4 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                  {t('security.metrics.recentEvents')}
                </h2>
                <p className="text-xs text-slate-400">
                  {t('security.metrics.recentEventsSub')}
                </p>
              </div>

              <Link
                to={'/settings/security/audit-logs' as any}
                className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 font-semibold"
              >
                <span>{t('security.metrics.fullAuditLog')}</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <SecurityAuditLogTable logs={metrics.recentLogs} />
          </div>
        </>
      )}
    </div>
  )
}
