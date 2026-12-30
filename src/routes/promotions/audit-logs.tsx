import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PromotionAuditLogsTable } from '@/modules/promotions/components/PromotionAuditLogsTable'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import { listPromotionAuditLogsServerFn } from '@/modules/promotions/api/reports.api'

export const Route = createFileRoute('/promotions/audit-logs')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.auditLogsTitle'),
      description: i18n.t('promotions:meta.auditLogsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionAuditLogsRoute,
})

function PromotionAuditLogsRoute() {
  const { t } = useTranslation('promotions')
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    listPromotionAuditLogsServerFn({ data: { companyId: '1', limit: 100 } })
      .then((res) => setItems(res.items ?? []))
      .finally(() => setLoading(false))
  }, [])

  return (
    <ScreenGuard screenKey="promotions.governance.audit_logs">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('auditLogs.routeTitle')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('auditLogs.routeSubtitle')}
          </p>
        </div>
        <PromotionAuditLogsTable items={items} loading={loading} />
      </div>
    </ScreenGuard>
  )
}

