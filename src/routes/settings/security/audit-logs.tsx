import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { History, ArrowLeft } from 'lucide-react'
import { getSecurityAuditLogsServerFn } from '@/modules/rbac/api/dashboard.server'
import { SecurityAuditLogTable } from '@/modules/rbac/components/SecurityAuditLogTable'

export const Route = createFileRoute('/settings/security/audit-logs')({
  component: SecurityAuditLogsPage,
})

function SecurityAuditLogsPage() {
  const { t } = useTranslation()
  const [limit] = useState(100)
  const [offset] = useState(0)

  const { data, isLoading } = useQuery({
    queryKey: ['security', 'audit-logs', limit, offset],
    queryFn: () => getSecurityAuditLogsServerFn({ data: { limit, offset } }),
  })

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <History className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">
              {t('security.audit.title')}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('security.audit.subtitle')}
          </p>
        </div>

        <Link
          to={'/settings/security' as any}
          className="inline-flex items-center text-xs text-muted-foreground hover:text-white"
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          {t('security.title')}
        </Link>
      </div>

      {/* Table */}
      <SecurityAuditLogTable
        logs={data?.logs || []}
        total={data?.total}
        isLoading={isLoading}
      />
    </div>
  )
}
