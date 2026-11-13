import React from 'react'
import { ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface PromotionAuditLogsTableProps {
  items: any[]
  loading?: boolean
}

export function PromotionAuditLogsTable({ items, loading }: PromotionAuditLogsTableProps) {
  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Immutable Promotion & Coupon Audit Trail</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground py-6">Loading audit trail...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6">No audit entries logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="text-left p-2">Timestamp</th>
                  <th className="text-left p-2">Entity</th>
                  <th className="text-left p-2">Action</th>
                  <th className="text-left p-2">Actor</th>
                  <th className="text-left p-2">Reason</th>
                  <th className="text-left p-2">Before / After Diff</th>
                </tr>
              </thead>
              <tbody>
                {items.map((log) => (
                  <tr key={String(log.id)} className="border-b align-top hover:bg-muted/20">
                    <td className="p-2 font-mono whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="p-2">
                      <Badge variant="outline">{log.entityType}</Badge> #{log.entityId}
                    </td>
                    <td className="p-2 font-semibold">{log.action}</td>
                    <td className="p-2">
                      {log.actorEmployee
                        ? `${log.actorEmployee.firstName ?? ''} ${log.actorEmployee.lastName ?? ''}`.trim() ||
                          log.actorEmployee.fullName ||
                          `Emp #${log.actorEmployeeId}`
                        : log.actorEmployeeId
                          ? `Emp #${log.actorEmployeeId}`
                          : 'System'}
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
