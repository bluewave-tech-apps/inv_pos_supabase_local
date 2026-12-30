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
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary-text border border-primary/20">
              <Shield className="h-5 w-5" />
            </div>
            <h1 className="apple-display text-2xl font-semibold text-foreground">
              {t('security.title')}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('security.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={'/settings/security/role-matrix' as any}
            className="px-4 py-1.5 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground font-semibold text-xs transition-all active:scale-[0.96]"
          >
            {t('security.permissionMatrixBtn')}
          </Link>
          <Link
            to={'/settings/security/audit-logs' as any}
            className="px-4 py-1.5 rounded-full bg-secondary hover:bg-secondary/80 text-foreground font-semibold text-xs border border-border transition-all active:scale-[0.96]"
          >
            {t('security.auditTrailBtn')}
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-24 text-muted-foreground text-xs gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-primary-text" />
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
          <div className="space-y-4 pt-4 border-t border-border">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-foreground uppercase tracking-wider">
                  {t('security.metrics.recentEvents')}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t('security.metrics.recentEventsSub')}
                </p>
              </div>

              <Link
                to={'/settings/security/audit-logs' as any}
                className="inline-flex items-center gap-1.5 text-xs text-primary-text hover:underline font-semibold"
              >
                <span>{t('security.metrics.fullAuditLog')}</span>
                <ArrowRight className="h-3 w-3 rtl:rotate-180" />
              </Link>
            </div>

            <SecurityAuditLogTable logs={metrics.recentLogs} />
          </div>
        </>
      )}
    </div>
  )
}
