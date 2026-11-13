import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PromotionAuditLogsTable } from '@/modules/promotions/components/PromotionAuditLogsTable'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import { listPromotionAuditLogsServerFn } from '@/modules/promotions/api/reports.api'

export const Route = createFileRoute('/promotions/audit-logs')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Promotion Audit Logs',
      description: 'Tamper-proof append-only audit log of all promotion, coupon, and settings events.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionAuditLogsRoute,
})

function PromotionAuditLogsRoute() {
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
          <h1 className="text-2xl font-bold tracking-tight">Promotion Audit Logs</h1>
          <p className="text-sm text-muted-foreground">
            Immutable compliance history of approvals, rule publishes, coupon generation, and overrides.
          </p>
        </div>
        <PromotionAuditLogsTable items={items} loading={loading} />
      </div>
    </ScreenGuard>
  )
}

