import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  RefreshCw,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import {
  listPosOfflineOperationsServerFn,
  resolvePosOfflineConflictServerFn,
  syncPosOfflineOperationsServerFn,
} from '../api/pos-offline.api'
import { usePosOfflineQueueStore } from '../stores/pos-offline-queue.store'
import { useAuthStore } from '@/modules/auth/hooks/useAuth'
import type { PosOfflineOperationDto, PosOfflineOperationStatus } from '../types/pos.types'

export const PosOfflineQueuePanel: React.FC = () => {
  const { t, i18n } = useTranslation('pos')
  const locale = i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US'
  const qc = useQueryClient()
  const activeCompanyId = useAuthStore(
    (s) => s.employeeProfile?.companyId ?? s.employeeProfile?.primaryBranchId ?? null
  )
  const {
    isOnline,
    isSyncing,
    operations: rawLocalOps,
    lastSyncedAt,
    setOnlineStatus,
    setSyncing,
    setLastSyncResult,
    markOperationResult,
    removeSyncedOperations,
  } = usePosOfflineQueueStore()

  const localOps = React.useMemo(
    () =>
      activeCompanyId
        ? rawLocalOps.filter((op) => Boolean(op.companyId) && op.companyId === activeCompanyId)
        : [],
    [rawLocalOps, activeCompanyId]
  )

  const [statusFilter, setStatusFilter] = useState<'ALL' | PosOfflineOperationStatus>('ALL')
  const [resolveTarget, setResolveTarget] = useState<PosOfflineOperationDto | null>(null)
  const [resolutionAction, setResolutionAction] = useState<
    'RETRY_WITH_OVERRIDE' | 'ACCEPT_BACKORDER' | 'DISCARD'
  >('RETRY_WITH_OVERRIDE')
  const [approvalId, setApprovalId] = useState('')
  const [notes, setNotes] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    const handleOnline = () => setOnlineStatus(true)
    const handleOffline = () => setOnlineStatus(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [setOnlineStatus])

  const { data: serverQueue, isFetching, refetch } = useQuery({
    queryKey: ['pos-offline-operations', statusFilter],
    queryFn: () =>
      listPosOfflineOperationsServerFn({
        data: {
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
        },
      }),
  })

  const syncLocalQueue = async () => {
    const pending = localOps.filter((o) => o.status === 'QUEUED' || o.status === 'FAILED')
    if (pending.length === 0) return

    setSyncing(true)
    setErrorMsg(null)
    try {
      // Group locally buffered operations by terminal ID
      const byTerminal = new Map<string, typeof pending>()
      for (const op of pending) {
        const list = byTerminal.get(op.posTerminalId) ?? []
        list.push(op)
        byTerminal.set(op.posTerminalId, list)
      }

      for (const [termId, ops] of byTerminal.entries()) {
        const res = await syncPosOfflineOperationsServerFn({
          data: {
            posTerminalId: termId,
            posDeviceId: ops[0]?.posDeviceId ?? null,
            operations: ops.map((o) => ({
              localOperationId: o.localOperationId,
              idempotencyKey: o.idempotencyKey,
              operationType: o.operationType,
              offlineCreatedAt: o.offlineCreatedAt,
              payload: o.payload,
            })),
          },
        })

        for (const rOp of res.operations) {
          markOperationResult(rOp.localOperationId, {
            status:
              rOp.status === 'SYNCED' || rOp.status === 'RESOLVED'
                ? 'SYNCED'
                : rOp.status === 'CONFLICT'
                  ? 'CONFLICT'
                  : 'FAILED',
            lastError: rOp.errorMessage ?? null,
            syncedInvoiceId: rOp.syncedInvoiceId ?? null,
          })
        }
      }
      setLastSyncResult(new Date().toISOString())
      setFeedback(t('cartOps.offline.syncSuccess'))
      qc.invalidateQueries({ queryKey: ['pos-offline-operations'] })
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('cartOps.offline.syncFailed')
      setErrorMsg(msg)
      setLastSyncResult(new Date().toISOString(), msg)
    } finally {
      setSyncing(false)
    }
  }

  const resolveMutation = useMutation({
    mutationFn: () =>
      resolvePosOfflineConflictServerFn({
        data: {
          offlineOperationId: resolveTarget!.id,
          resolution: resolutionAction,
          approvalId: approvalId.trim() || undefined,
          notes: notes.trim() || undefined,
        },
      }),
    onSuccess: (updated) => {
      setResolveTarget(null)
      setApprovalId('')
      setNotes('')
      setErrorMsg(null)
      setFeedback(
        t('cartOps.offline.conflictUpdated', {
          id: updated.localOperationId,
          status: t(`cartOps.offline.statuses.${updated.status}`, {
            defaultValue: updated.status,
          }),
        })
      )
      qc.invalidateQueries({ queryKey: ['pos-offline-operations'] })
    },
    onError: (err) =>
      setErrorMsg(err instanceof Error ? err.message : t('cartOps.offline.resolveFailed')),
  })

  const columns = React.useMemo<ColumnDef<PosOfflineOperationDto>[]>(
    () => [
      {
        accessorKey: 'localOperationId',
        header: t('cartOps.offline.colLocalOpId'),
        cell: ({ row }) => (
          <div>
            <div className="font-mono text-xs font-semibold">{row.original.localOperationId}</div>
            <div className="text-[11px] text-muted-foreground">
              {t(`cartOps.offline.opTypes.${row.original.operationType}`, {
                defaultValue: row.original.operationType,
              })}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'posTerminalId',
        header: t('cartOps.offline.colTerminal'),
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.posTerminalId}</span>,
      },
      {
        accessorKey: 'offlineCreatedAt',
        header: t('cartOps.offline.colQueuedAt'),
        cell: ({ row }) => (
          <span className="text-xs">
            {new Date(row.original.offlineCreatedAt).toLocaleString(locale)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: t('cartOps.offline.colStatus'),
        cell: ({ row }) => {
          const st = row.original.status
          const variant =
            st === 'SYNCED' || st === 'RESOLVED'
              ? 'default'
              : st === 'CONFLICT' || st === 'FAILED'
                ? 'destructive'
                : 'secondary'
          return (
            <div className="space-y-0.5">
              <Badge variant={variant}>
                {t(`cartOps.offline.statuses.${st}`, { defaultValue: st })}
              </Badge>
              {row.original.conflictType && (
                <div className="font-mono text-[10px] text-destructive">
                  {row.original.conflictType}
                </div>
              )}
            </div>
          )
        },
      },
      {
        accessorKey: 'errorMessage',
        header: t('cartOps.offline.colDetails'),
        cell: ({ row }) =>
          row.original.syncedInvoiceId ? (
            <span className="font-mono text-xs text-emerald-700">
              {t('cartOps.offline.invoiceNumber', { id: row.original.syncedInvoiceId })}
            </span>
          ) : (
            <span className="text-xs text-destructive">{row.original.errorMessage ?? '—'}</span>
          ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          row.original.status === 'CONFLICT' || row.original.status === 'FAILED' ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setResolveTarget(row.original)
                setResolutionAction('RETRY_WITH_OVERRIDE')
              }}
            >
              {t('cartOps.offline.resolveConflict')}
            </Button>
          ) : null,
      },
    ],
    [t, locale]
  )

  const table = useReactTable({
    data: serverQueue?.operations ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const localPendingCount = localOps.filter(
    (o) => o.status === 'QUEUED' || o.status === 'FAILED'
  ).length

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {/* Connectivity & Local Browser Buffer Card */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              {isOnline ? (
                <Wifi className="h-4 w-4 text-emerald-600" />
              ) : (
                <WifiOff className="h-4 w-4 text-amber-500" />
              )}
              {t('cartOps.offline.connectivityTitle')}
            </CardTitle>
            <CardDescription>
              {t('cartOps.offline.localPending', { count: localPendingCount })}
              {lastSyncedAt
                ? t('cartOps.offline.lastSynced', {
                    time: new Date(lastSyncedAt).toLocaleTimeString(locale),
                  })
                : ''}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={isOnline ? 'default' : 'destructive'}>
              {isOnline ? t('cartOps.offline.online') : t('cartOps.offline.offlineMode')}
            </Badge>
            <Button
              size="sm"
              onClick={() => void syncLocalQueue()}
              disabled={isSyncing || !isOnline || localPendingCount === 0}
            >
              <CloudUpload className="me-1.5 h-4 w-4" />
              {t('cartOps.offline.syncNow', { count: localPendingCount })}
            </Button>
            {localOps.some((o) => o.status === 'SYNCED') && (
              <Button size="sm" variant="ghost" onClick={removeSyncedOperations}>
                <Trash2 className="me-1.5 h-4 w-4" /> {t('cartOps.offline.clearSynced')}
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Server Sync Summary Counters */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">{t('cartOps.offline.counterPending')}</div>
            <div className="text-xl font-bold">{serverQueue?.counts.pending ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">{t('cartOps.offline.counterSynced')}</div>
            <div className="flex items-center gap-1 text-xl font-bold text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              {serverQueue?.counts.synced ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">{t('cartOps.offline.counterConflicts')}</div>
            <div className="flex items-center gap-1 text-xl font-bold text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {serverQueue?.counts.conflict ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">{t('cartOps.offline.counterFailed')}</div>
            <div className="text-xl font-bold text-amber-600">{serverQueue?.counts.failed ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">{t('cartOps.offline.counterResolved')}</div>
            <div className="text-xl font-bold">{serverQueue?.counts.resolved ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">{t('cartOps.offline.counterDiscarded')}</div>
            <div className="text-xl font-bold text-muted-foreground">
              {serverQueue?.counts.discarded ?? 0}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Server Synchronized Queue Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">{t('cartOps.offline.serverQueueTitle')}</CardTitle>
            <CardDescription>
              {t('cartOps.offline.serverQueueDesc')}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as 'ALL' | PosOfflineOperationStatus)}
            >
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('cartOps.offline.allStatuses')}</SelectItem>
                <SelectItem value="CONFLICT">{t('cartOps.offline.statuses.CONFLICT')}</SelectItem>
                <SelectItem value="FAILED">{t('cartOps.offline.statuses.FAILED')}</SelectItem>
                <SelectItem value="SYNCED">{t('cartOps.offline.statuses.SYNCED')}</SelectItem>
                <SelectItem value="RESOLVED">{t('cartOps.offline.statuses.RESOLVED')}</SelectItem>
                <SelectItem value="DISCARDED">{t('cartOps.offline.statuses.DISCARDED')}</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              aria-label={t('cartOps.offline.refreshAria')}
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id}>
                  {hg.headers.map((h) => (
                    <TableHead key={h.id}>
                      {flexRender(h.column.columnDef.header, h.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="text-center text-muted-foreground">
                    {t('cartOps.offline.emptyTable')}
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((r) => (
                  <TableRow key={r.id}>
                    {r.getVisibleCells().map((c) => (
                      <TableCell key={c.id}>
                        {flexRender(c.column.columnDef.cell, c.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Supervisor Conflict Resolution Dialog */}
      <Dialog
        open={Boolean(resolveTarget)}
        onOpenChange={(open) => !open && setResolveTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('cartOps.offline.resolveDialogTitle', {
                id: resolveTarget?.localOperationId ?? '',
              })}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded bg-destructive/10 p-3 text-xs text-destructive">
              {resolveTarget?.errorMessage}
            </div>
            <div className="space-y-1.5">
              <Label>{t('cartOps.offline.strategyLabel')}</Label>
              <Select
                value={resolutionAction}
                onValueChange={(v) =>
                  setResolutionAction(v as 'RETRY_WITH_OVERRIDE' | 'ACCEPT_BACKORDER' | 'DISCARD')
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="RETRY_WITH_OVERRIDE">
                    {t('cartOps.offline.strategyRetryOverride')}
                  </SelectItem>
                  <SelectItem value="ACCEPT_BACKORDER">
                    {t('cartOps.offline.strategyAcceptBackorder')}
                  </SelectItem>
                  <SelectItem value="DISCARD">
                    {t('cartOps.offline.strategyDiscard')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t('cartOps.offline.approvalIdLabel')}</Label>
              <Input
                placeholder={t('cartOps.offline.approvalIdPlaceholder')}
                value={approvalId}
                onChange={(e) => setApprovalId(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('cartOps.offline.notesLabel')}</Label>
              <Textarea
                rows={2}
                placeholder={t('cartOps.offline.notesPlaceholder')}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveTarget(null)}>
              {t('cartOps.offline.cancel')}
            </Button>
            <Button
              onClick={() => resolveMutation.mutate()}
              disabled={resolveMutation.isPending}
            >
              {t('cartOps.offline.confirmResolution')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

