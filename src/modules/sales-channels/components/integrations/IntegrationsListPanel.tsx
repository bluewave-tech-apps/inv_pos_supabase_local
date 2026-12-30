import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  Boxes,
  CheckCircle2,
  ExternalLink,
  Layers,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react'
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  listIntegrationsServerFn,
  deleteIntegrationServerFn,
  testIntegrationConnectionServerFn,
  triggerIntegrationSyncServerFn,
} from '../../api/sales-channels-integrations.api'
import { formatLocaleDateTime } from '@/lib/i18n/format'
import { translateChannelEnum } from '../../utils/sales-channels-i18n'
import { IntegrationCredentialsModal } from './IntegrationCredentialsModal'
import type { MaskedIntegrationDto } from '../../services/sales-channel-integration.service'

interface IntegrationsListPanelProps {
  channelId: string
}

export function IntegrationsListPanel({ channelId }: IntegrationsListPanelProps) {
  const { t, i18n } = useTranslation('sales-channels')
  const queryClient = useQueryClient()
  const [selectedIntegration, setSelectedIntegration] = useState<MaskedIntegrationDto | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const query = useQuery({
    queryKey: ['sales-channels', 'integrations', channelId],
    queryFn: () => listIntegrationsServerFn({ data: { channelId } }),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'integrations', channelId] })
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'logs', channelId] })
  }

  const deleteMutation = useMutation({
    mutationFn: (integrationId: string) =>
      deleteIntegrationServerFn({ data: { channelId, integrationId } }),
    onSuccess: () => {
      setMessage({ type: 'success', text: t('integrations.list.messages.deleted') })
      invalidate()
    },
    onError: (err: any) => {
      setMessage({ type: 'error', text: err?.message || t('integrations.list.errors.deleteFailed') })
    },
  })

  const testMutation = useMutation({
    mutationFn: (integrationId: string) =>
      testIntegrationConnectionServerFn({ data: { channelId, integrationId } }),
    onSuccess: (res: any) => {
      setMessage({
        type: res.success ? 'success' : 'error',
        text: t('integrations.list.messages.connectionTestResult', {
          message: res.message,
          latencyMs: res.latencyMs,
        }),
      })
      invalidate()
    },
    onError: (err: any) => {
      setMessage({ type: 'error', text: err?.message || t('integrations.list.errors.testFailed') })
    },
  })

  const syncMutation = useMutation({
    mutationFn: ({
      integrationId,
      jobType,
    }: {
      integrationId: string
      jobType: 'CATALOG_PUSH' | 'INVENTORY_PUSH' | 'ORDER_IMPORT'
    }) => triggerIntegrationSyncServerFn({ data: { channelId, integrationId, jobType } }),
    onSuccess: (res: any) => {
      setMessage({
        type: 'success',
        text: t('integrations.list.messages.syncTriggered', {
          status: t(`syncStatuses.${res.status}`, { defaultValue: res.status }),
          succeeded: res.itemsSucceeded,
          failed: res.itemsFailed,
        }),
      })
      invalidate()
    },
    onError: (err: any) => {
      setMessage({ type: 'error', text: err?.message || t('integrations.list.errors.syncFailed') })
    },
  })

  const integrations = query.data ?? []

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <Zap className="h-5 w-5 text-indigo-500" />
            {t('integrations.list.title')}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {t('integrations.list.subtitle')}
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setSelectedIntegration(null)
            setIsModalOpen(true)
          }}
        >
          <Plus className="me-1.5 h-4 w-4" />
          {t('integrations.list.addIntegration')}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {message && (
          <div
            className={`rounded-md p-3 text-sm ${
              message.type === 'success'
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-destructive/15 text-destructive'
            }`}
          >
            {message.text}
          </div>
        )}

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('integrations.list.table.provider')}</TableHead>
                <TableHead>{t('integrations.list.table.accountStore')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead>{t('integrations.list.table.credentialsVault')}</TableHead>
                <TableHead>{t('integrations.list.table.lastSync')}</TableHead>
                <TableHead className="text-end">{t('integrations.list.table.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {integrations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    {t('integrations.list.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                integrations.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-semibold">
                      {translateChannelEnum(t, 'providers', item.provider)}
                    </TableCell>
                    <TableCell>
                      <div>{item.externalAccountId}</div>
                      {item.externalStoreId && (
                        <div className="text-xs text-muted-foreground">{item.externalStoreId}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.connectionStatus === 'CONNECTED' ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25">
                          <CheckCircle2 className="me-1 h-3 w-3" />
                          {t('integrationStatuses.CONNECTED')}
                        </Badge>
                      ) : item.connectionStatus === 'ERROR' ? (
                        <Badge variant="destructive">
                          <XCircle className="me-1 h-3 w-3" />
                          {t('integrationStatuses.ERROR')}
                        </Badge>
                      ) : (
                        <Badge variant="secondary">
                          {t(`integrationStatuses.${item.connectionStatus}`, {
                            defaultValue: item.connectionStatus,
                          })}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.hasCredentials ? (
                        <div className="flex items-center gap-1.5 text-xs font-mono">
                          <Badge variant="outline">{item.keyHint ?? '••••'}</Badge>
                          <span className="text-muted-foreground">
                            {t('integrations.list.keyVersionBadge', {
                              version: item.encryptionKeyVersion,
                            })}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {t('integrations.list.noCredentials')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.lastSyncAt ? (
                        <div className="text-xs">
                          <div>{formatLocaleDateTime(item.lastSyncAt, i18n.language)}</div>
                          <Badge variant="outline" className="mt-0.5 text-[10px]">
                            {t(`syncStatuses.${item.lastSyncStatus}`, {
                              defaultValue: item.lastSyncStatus,
                            })}
                          </Badge>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {t('integrations.common.never')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => testMutation.mutate(item.id)}
                          disabled={testMutation.isPending}
                        >
                          <RefreshCw className="me-1 h-3 w-3" />
                          {t('integrations.list.actions.test')}
                        </Button>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="sm" variant="secondary">
                              {t('integrations.list.actions.sync')}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() =>
                                syncMutation.mutate({
                                  integrationId: item.id,
                                  jobType: 'CATALOG_PUSH',
                                })
                              }
                            >
                              <Layers className="me-2 h-4 w-4" />
                              {t('integrations.list.actions.pushCatalog')}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                syncMutation.mutate({
                                  integrationId: item.id,
                                  jobType: 'INVENTORY_PUSH',
                                })
                              }
                            >
                              <Boxes className="me-2 h-4 w-4" />
                              {t('integrations.list.actions.pushInventory')}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>

                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setSelectedIntegration(item)
                            setIsModalOpen(true)
                          }}
                        >
                          <Settings className="h-4 w-4" />
                        </Button>

                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => deleteMutation.mutate(item.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <IntegrationCredentialsModal
        channelId={channelId}
        integration={selectedIntegration}
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setSelectedIntegration(null)
        }}
      />
    </Card>
  )
}

