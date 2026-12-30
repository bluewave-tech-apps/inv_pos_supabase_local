/**
 * Pricing Audit Log Table Component
 * Feature: 012-price-list-engine (US9: T082)
 *
 * Visualizes the immutable chronological audit trail of price list version actions,
 * approvals, rejections, and line updates.
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { History, Clock, User, FileCode, CheckCircle2, XCircle } from 'lucide-react'
import { formatLocaleDate, getIntlLocale } from '@/lib/i18n/format'
import type { PriceListVersionHistoryDTO } from '../types/pricing.types'

interface PricingAuditLogTableProps {
  history: PriceListVersionHistoryDTO[]
  title?: string
}

export const PricingAuditLogTable: React.FC<PricingAuditLogTableProps> = ({
  history,
  title,
}) => {
  const { t, i18n } = useTranslation('pricing')
  const [selectedPayload, setSelectedPayload] = useState<Record<string, unknown> | null>(null)

  const getActionBadge = (action: string) => {
    const label = t(`auditActions.${action}`, { defaultValue: action })
    switch (action) {
      case 'PUBLISHED':
        return <Badge className="bg-emerald-600 text-white text-[10px]">{label}</Badge>
      case 'APPROVED':
        return <Badge className="bg-blue-600 text-white text-[10px]">{label}</Badge>
      case 'SUBMITTED':
        return <Badge variant="secondary" className="text-[10px]">{label}</Badge>
      case 'REJECTED':
        return <Badge variant="destructive" className="text-[10px]">{label}</Badge>
      case 'RETIRED':
        return <Badge variant="outline" className="text-[10px] text-muted-foreground">{label}</Badge>
      default:
        return <Badge variant="outline" className="text-[10px]">{label}</Badge>
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-3 border-b">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-primary" />
          <CardTitle className="text-sm font-semibold">{title || t('auditTable.defaultTitle')}</CardTitle>
        </div>
        <CardDescription className="text-xs">
          {t('auditTable.description')}
        </CardDescription>
      </CardHeader>

      <CardContent className="p-0">
        {history.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            {t('auditTable.empty')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="p-2.5 text-start w-36">{t('auditTable.colTimestamp')}</th>
                  <th className="p-2.5 text-start w-28">{t('auditTable.colAction')}</th>
                  <th className="p-2.5 text-start w-36">{t('auditTable.colActor')}</th>
                  <th className="p-2.5 text-start">{t('auditTable.colNotes')}</th>
                  <th className="p-2.5 text-end w-20">{t('auditTable.colDetails')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((entry) => (
                  <tr key={entry.id} className="hover:bg-muted/30">
                    <td className="p-2.5 font-mono text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{formatLocaleDate(entry.createdAt, i18n.language)}</span>
                        <span className="text-[10px]">
                          {new Date(entry.createdAt).toLocaleTimeString(getIntlLocale(i18n.language), {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </td>
                    <td className="p-2.5">{getActionBadge(entry.action)}</td>
                    <td className="p-2.5">
                      <div className="flex items-center gap-1 font-medium text-foreground">
                        <User className="h-3 w-3 text-muted-foreground shrink-0" />
                        <span>
                          {entry.actorEmployeeName ||
                            t('auditTable.userFallback', {
                              id: entry.actorEmployeeId || t('auditTable.systemFallback'),
                            })}
                        </span>
                      </div>
                    </td>
                    <td className="p-2.5 text-muted-foreground">
                      {entry.notes || '—'}
                    </td>
                    <td className="p-2.5 text-end">
                      {entry.diffPayload ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedPayload(entry.diffPayload ?? null)}
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-primary"
                        >
                          <FileCode className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-[10px]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* JSON Payload Viewer */}
        {selectedPayload && (
          <div className="p-3 bg-muted/40 border-t space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">{t('auditTable.payloadTitle')}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedPayload(null)}
                className="h-6 text-xs text-muted-foreground"
              >
                {t('common.close')}
              </Button>
            </div>
            <pre className="p-2 bg-background border rounded text-[10px] font-mono overflow-x-auto max-h-40">
              {JSON.stringify(selectedPayload, null, 2)}
            </pre>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
