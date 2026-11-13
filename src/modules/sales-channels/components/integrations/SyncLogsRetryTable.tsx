import React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle, Clock, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  listIntegrationLogsServerFn,
  triggerIntegrationSyncServerFn,
} from '../../api/sales-channels-integrations.api'

interface SyncLogsRetryTableProps {
  channelId: string
}

export function SyncLogsRetryTable({ channelId }: SyncLogsRetryTableProps) {
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['sales-channels', 'logs', channelId],
    queryFn: () => listIntegrationLogsServerFn({ data: { channelId } }),
  })

  const retryMutation = useMutation({
    mutationFn: (log: any) =>
      triggerIntegrationSyncServerFn({
        data: {
          channelId,
          integrationId: log.integrationId,
          jobType: log.jobType,
          retryLogId: log.id,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-channels', 'logs', channelId] })
    },
  })

  const logs = query.data ?? []

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div className="space-y-1">
          <CardTitle className="text-base flex items-center gap-2">
            <Clock className="h-5 w-5 text-indigo-500" />
            Integration Sync Logs & Webhook History
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Audit trail of outbound catalog/inventory pushes and inbound webhook order ingestion.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => queryClient.invalidateQueries({ queryKey: ['sales-channels', 'logs', channelId] })}
        >
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Refresh
        </Button>
      </CardHeader>

      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Job Type</TableHead>
                <TableHead>Direction</TableHead>
                <TableHead>Items (OK / Fail)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Error Message</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                    No sync logs recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(log.startedAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium">{log.jobType}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {log.direction}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className="text-emerald-600 font-medium">{log.itemsSucceeded}</span> /{' '}
                      <span className={log.itemsFailed > 0 ? 'text-destructive font-medium' : 'text-muted-foreground'}>
                        {log.itemsFailed}
                      </span>{' '}
                      of {log.itemsTotal}
                    </TableCell>
                    <TableCell>
                      {log.status === 'SUCCESS' ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700">
                          <CheckCircle className="mr-1 h-3 w-3" />
                          Success
                        </Badge>
                      ) : log.status === 'RUNNING' ? (
                        <Badge variant="secondary">
                          <RefreshCw className="mr-1 h-3 w-3 animate-spin" />
                          Running
                        </Badge>
                      ) : (
                        <Badge variant="destructive">
                          <AlertTriangle className="mr-1 h-3 w-3" />
                          {log.status}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[250px] truncate text-xs text-destructive">
                      {log.errorMessage ?? '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      {log.status !== 'SUCCESS' && log.status !== 'RUNNING' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => retryMutation.mutate(log)}
                          disabled={retryMutation.isPending}
                        >
                          <RefreshCw className="mr-1 h-3 w-3" />
                          Retry
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}

