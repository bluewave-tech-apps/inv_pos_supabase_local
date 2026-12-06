import React from 'react'
import { useTranslation } from 'react-i18next'
import { ShieldCheck } from 'lucide-react'
import { formatLocaleDateTime } from '@/lib/i18n/format'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface PromotionAuditLogsTableProps {
  items: any[]
  loading?: boolean
}

export function PromotionAuditLogsTable({ items, loading }: PromotionAuditLogsTableProps) {
  const { t, i18n } = useTranslation('promotions')
  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>{t('auditLogs.cardTitle')}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground py-6">{t('auditLogs.loading')}</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6">{t('auditLogs.empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="text-start p-2">{t('auditLogs.colTimestamp')}</th>
                  <th className="text-start p-2">{t('auditLogs.colEntity')}</th>
                  <th className="text-start p-2">{t('auditLogs.colAction')}</th>
                  <th className="text-start p-2">{t('auditLogs.colActor')}</th>
                  <th className="text-start p-2">{t('auditLogs.colReason')}</th>
                  <th className="text-start p-2">{t('auditLogs.colDiff')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((log) => (
                  <tr key={String(log.id)} className="border-b align-top hover:bg-muted/20">
                    <td className="p-2 font-mono whitespace-nowrap">
                      {formatLocaleDateTime(log.createdAt, i18n.language)}
                    </td>
                    <td className="p-2">
                      <Badge variant="outline">{log.entityType}</Badge> #{log.entityId}
                    </td>
                    <td className="p-2 font-semibold">{log.action}</td>
                    <td className="p-2">
                      {log.actorEmployee
                        ? `${log.actorEmployee.firstName ?? ''} ${log.actorEmployee.lastName ?? ''}`.trim() ||
                          log.actorEmployee.fullName ||
                          t('common.empPrefix', { id: log.actorEmployeeId })
                        : log.actorEmployeeId
                          ? t('common.empPrefix', { id: log.actorEmployeeId })
                          : t('common.system')}
                    </td>
                    <td className="p-2 text-muted-foreground">{log.reason ?? '-'}</td>
                    <td className="p-2 font-mono text-[10px] max-w-sm truncate">
                      {log.afterState ? JSON.stringify(log.afterState) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
