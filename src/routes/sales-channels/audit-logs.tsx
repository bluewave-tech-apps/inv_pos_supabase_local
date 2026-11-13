import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'
import { ChannelAuditLogsTable } from '@/modules/sales-channels/components/audit/ChannelAuditLogsTable'
import { getSalesChannelAuditLogsServerFn } from '@/modules/sales-channels/api/sales-channels-reports.api'

export const Route = createFileRoute('/sales-channels/audit-logs')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Sales Channels Audit Logs',
      description:
        'Immutable, secret-redacted compliance audit trail for sales channel configurations, lifecycle approvals, and security events.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: SalesChannelsAuditLogsRoute,
})

function SalesChannelsAuditLogsRoute() {
  const [page, setPage] = useState(1)
  const pageSize = 50
  const [filters, setFilters] = useState<{ action?: string; entityType?: string }>({})

  const auditQuery = useQuery({
    queryKey: ['sales-channels', 'audit-logs', { page, pageSize, ...filters }],
    queryFn: () =>
      getSalesChannelAuditLogsServerFn({
        data: {
          page,
          pageSize,
          action: filters.action,
          entityType: filters.entityType,
        },
      }),
  })

  return (
    <ScreenGuard screenKey="sales_channels.audit_logs">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Link to="/sales-channels">
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-primary" />
                Sales Channels Compliance & Audit Logs
              </h1>
              <p className="text-sm text-muted-foreground">
                Tamper-evident chronological compliance trail tracking commercial mutations, approvals, and security denials
              </p>
            </div>
          </div>
        </div>

        <ChannelAuditLogsTable
          logs={auditQuery.data?.items ?? []}
          total={auditQuery.data?.total ?? 0}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onFilterChange={(newFilters) => {
            setFilters(newFilters)
            setPage(1)
          }}
          isLoading={auditQuery.isLoading}
        />
      </div>
    </ScreenGuard>
  )
}
