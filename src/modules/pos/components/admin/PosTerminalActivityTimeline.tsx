import React from 'react'
import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export interface TerminalActivityEntry {
  id: string
  eventType: string
  targetEntityType: string
  targetEntityId: string
  actorEmployeeId: string | null
  actorName: string | null
  reason: string | null
  createdAt: string
}

export function PosTerminalActivityTimeline({
  entries,
}: {
  entries: TerminalActivityEntry[]
}) {
  const { t, i18n } = useTranslation('pos')
  const locale = i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US'

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="h-4 w-4 text-amber-400" />
          {t('adminExt.terminalActivity.title')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('adminExt.terminalActivity.empty')}</p>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => {
              const actor =
                entry.actorName ||
                (entry.actorEmployeeId
                  ? t('adminExt.terminalActivity.employeeRef', { id: entry.actorEmployeeId })
                  : t('adminExt.terminalActivity.systemActor'))
              return (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 p-3 text-sm"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-mono text-xs">
                        {entry.eventType}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {t('adminExt.terminalActivity.byActor', { actor })}
                      </span>
                    </div>
                    {entry.reason && (
                      <p className="text-xs text-muted-foreground">
                        {t('adminExt.terminalActivity.reason', { reason: entry.reason })}
                      </p>
                    )}
                  </div>
                  <span className="font-mono text-xs text-muted-foreground">
                    {new Date(entry.createdAt).toLocaleString(locale)}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

