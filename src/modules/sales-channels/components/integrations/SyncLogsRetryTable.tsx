import React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle, Clock, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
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
  const { t, i18n } = useTranslation('sales-channels')
  const locale = i18n.language?.startsWith('ar') ? 'ar-EG' : 'en-US'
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
            {t('integrations.logs.title')}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {t('integrations.logs.subtitle')}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => queryClient.invalidateQueries({ queryKey: ['sales-channels', 'logs', channelId] })}
        >
          <RefreshCw className="me-1.5 h-3.5 w-3.5" />
          {t('integrations.logs.refresh')}
        </Button>
      </CardHeader>

      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('integrations.logs.table.time')}</TableHead>
                <TableHead>{t('integrations.logs.table.jobType')}</TableHead>
                <TableHead>{t('integrations.logs.table.direction')}</TableHead>
                <TableHead>{t('integrations.logs.table.items')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead>{t('integrations.logs.table.errorMessage')}</TableHead>
                <TableHead className="text-end">{t('integrations.logs.table.action')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                    {t('integrations.logs.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(log.startedAt).toLocaleString(locale)}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium">
                      {t(`integrations.logs.jobTypes.${log.jobType}`, {
                        defaultValue: log.jobType,
                      })}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {t(`integrations.logs.directions.${log.direction}`, {
                          defaultValue: log.direction,
                        })}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className="text-emerald-600 font-medium">{log.itemsSucceeded}</span> /{' '}
                      <span className={log.itemsFailed > 0 ? 'text-destructive font-medium' : 'text-muted-foreground'}>
                        {log.itemsFailed}
                      </span>{' '}
                      {t('integrations.logs.ofTotal', { total: log.itemsTotal })}
                    </TableCell>
                    <TableCell>
                      {log.status === 'SUCCESS' ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700">
                          <CheckCircle className="me-1 h-3 w-3" />
                          {t('syncStatuses.SUCCESS')}
                        </Badge>
                      ) : log.status === 'RUNNING' ? (
                        <Badge variant="secondary">
                          <RefreshCw className="me-1 h-3 w-3 animate-spin" />
                          {t('syncStatuses.RUNNING')}
                        </Badge>
                      ) : (
                        <Badge variant="destructive">
                          <AlertTriangle className="me-1 h-3 w-3" />
                          {t(`syncStatuses.${log.status}`, { defaultValue: log.status })}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[250px] truncate text-xs text-destructive">
                      {log.errorMessage ?? '—'}
                    </TableCell>
                    <TableCell className="text-end">
                      {log.status !== 'SUCCESS' && log.status !== 'RUNNING' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => retryMutation.mutate(log)}
                          disabled={retryMutation.isPending}
                        >
                          <RefreshCw className="me-1 h-3 w-3" />
                          {t('integrations.logs.retry')}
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

