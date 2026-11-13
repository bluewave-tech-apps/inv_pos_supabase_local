import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
import { IntegrationCredentialsModal } from './IntegrationCredentialsModal'
import type { MaskedIntegrationDto } from '../../services/sales-channel-integration.service'

interface IntegrationsListPanelProps {
  channelId: string
}

export function IntegrationsListPanel({ channelId }: IntegrationsListPanelProps) {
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
      setMessage({ type: 'success', text: 'Integration deleted successfully.' })
      invalidate()
    },
    onError: (err: any) => {
      setMessage({ type: 'error', text: err?.message || 'Failed to delete integration.' })
    },
  })

  const testMutation = useMutation({
    mutationFn: (integrationId: string) =>
      testIntegrationConnectionServerFn({ data: { channelId, integrationId } }),
    onSuccess: (res: any) => {
      setMessage({
        type: res.success ? 'success' : 'error',
        text: `Connection test: ${res.message} (${res.latencyMs}ms)`,
      })
      invalidate()
    },
    onError: (err: any) => {
      setMessage({ type: 'error', text: err?.message || 'Connection test failed.' })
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
        text: `Sync triggered: ${res.status} (${res.itemsSucceeded} succeeded, ${res.itemsFailed} failed).`,
      })
      invalidate()
    },
    onError: (err: any) => {
      setMessage({ type: 'error', text: err?.message || 'Sync failed to trigger.' })
    },
  })

  const integrations = query.data ?? []

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <Zap className="h-5 w-5 text-indigo-500" />
            Marketplace Integrations & Webhook Adapters
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Connect Shopify, Amazon, Noon, Salla, Zid or custom webhooks with write-only AES-256-GCM vaulting.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setSelectedIntegration(null)
            setIsModalOpen(true)
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Add Integration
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
                <TableHead>Provider</TableHead>
                <TableHead>Account / Store</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Credentials Vault</TableHead>
                <TableHead>Last Sync</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {integrations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    No marketplace integrations configured for this sales channel.
                  </TableCell>
                </TableRow>
              ) : (
                integrations.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-semibold">{item.provider}</TableCell>
                    <TableCell>
                      <div>{item.externalAccountId}</div>
                      {item.externalStoreId && (
                        <div className="text-xs text-muted-foreground">{item.externalStoreId}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.connectionStatus === 'CONNECTED' ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Connected
                        </Badge>
                      ) : item.connectionStatus === 'ERROR' ? (
                        <Badge variant="destructive">
                          <XCircle className="mr-1 h-3 w-3" />
                          Error
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Disconnected</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.hasCredentials ? (
                        <div className="flex items-center gap-1.5 text-xs font-mono">
                          <Badge variant="outline">{item.keyHint ?? '••••'}</Badge>
                          <span className="text-muted-foreground">v{item.encryptionKeyVersion}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">None</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.lastSyncAt ? (
                        <div className="text-xs">
                          <div>{new Date(item.lastSyncAt).toLocaleString()}</div>
                          <Badge variant="outline" className="mt-0.5 text-[10px]">
                            {item.lastSyncStatus}
                          </Badge>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Never</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => testMutation.mutate(item.id)}
                          disabled={testMutation.isPending}
                        >
                          <RefreshCw className="mr-1 h-3 w-3" />
                          Test
                        </Button>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="sm" variant="secondary">
                              Sync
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
                              <Layers className="mr-2 h-4 w-4" />
                              Push Catalog Listings
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                syncMutation.mutate({
                                  integrationId: item.id,
                                  jobType: 'INVENTORY_PUSH',
                                })
                              }
                            >
                              <Boxes className="mr-2 h-4 w-4" />
                              Push Stock Inventory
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

