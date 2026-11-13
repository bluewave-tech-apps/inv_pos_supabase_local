import React from 'react'
import { History } from 'lucide-react'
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
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="h-4 w-4 text-amber-400" />
          Terminal Activity & Governance History
        </CardTitle>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No recorded audit events yet.</p>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => (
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
                      by {entry.actorName || (entry.actorEmployeeId ? `Emp #${entry.actorEmployeeId}` : 'System')}
                    </span>
                  </div>
                  {entry.reason && (
                    <p className="text-xs text-muted-foreground">Reason: {entry.reason}</p>
                  )}
                </div>
                <span className="font-mono text-xs text-muted-foreground">
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

