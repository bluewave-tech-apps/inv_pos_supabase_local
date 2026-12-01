import React, { useEffect, useState } from 'react'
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
      setFeedback('Synchronized pending offline queue with server.')
      qc.invalidateQueries({ queryKey: ['pos-offline-operations'] })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Offline batch sync failed.'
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
      setFeedback(`Operation ${updated.localOperationId} updated to ${updated.status}.`)
      qc.invalidateQueries({ queryKey: ['pos-offline-operations'] })
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to resolve conflict.'),
  })

  const columns = React.useMemo<ColumnDef<PosOfflineOperationDto>[]>(
    () => [
      {
        accessorKey: 'localOperationId',
        header: 'Local Op ID',
        cell: ({ row }) => (
          <div>
            <div className="font-mono text-xs font-semibold">{row.original.localOperationId}</div>
            <div className="text-[11px] text-muted-foreground">{row.original.operationType}</div>
          </div>
        ),
      },
      {
        accessorKey: 'posTerminalId',
        header: 'Terminal',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.posTerminalId}</span>,
      },
      {
        accessorKey: 'offlineCreatedAt',
        header: 'Queued At',
        cell: ({ row }) => (
          <span className="text-xs">{new Date(row.original.offlineCreatedAt).toLocaleString()}</span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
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
              <Badge variant={variant}>{st}</Badge>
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
        header: 'Invoice / Conflict Details',
        cell: ({ row }) =>
          row.original.syncedInvoiceId ? (
            <span className="font-mono text-xs text-emerald-700">
              Invoice #{row.original.syncedInvoiceId}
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
              Resolve Conflict
            </Button>
          ) : null,
      },
    ],
    []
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
              Terminal Connectivity & Local Sync Buffer
            </CardTitle>
            <CardDescription>
              Local pending operations: {localPendingCount}
              {lastSyncedAt ? ` · Last synced: ${new Date(lastSyncedAt).toLocaleTimeString()}` : ''}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={isOnline ? 'default' : 'destructive'}>
              {isOnline ? 'Online' : 'Offline Mode'}
            </Badge>
            <Button
              size="sm"
              onClick={() => void syncLocalQueue()}
              disabled={isSyncing || !isOnline || localPendingCount === 0}
            >
              <CloudUpload className="mr-1.5 h-4 w-4" />
              Sync Now ({localPendingCount})
            </Button>
            {localOps.some((o) => o.status === 'SYNCED') && (
              <Button size="sm" variant="ghost" onClick={removeSyncedOperations}>
                <Trash2 className="mr-1.5 h-4 w-4" /> Clear Synced
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Server Sync Summary Counters */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">Pending</div>
            <div className="text-xl font-bold">{serverQueue?.counts.pending ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">Synced</div>
            <div className="flex items-center gap-1 text-xl font-bold text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              {serverQueue?.counts.synced ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">Conflicts</div>
            <div className="flex items-center gap-1 text-xl font-bold text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {serverQueue?.counts.conflict ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">Failed</div>
            <div className="text-xl font-bold text-amber-600">{serverQueue?.counts.failed ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">Resolved</div>
            <div className="text-xl font-bold">{serverQueue?.counts.resolved ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">Discarded</div>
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
            <CardTitle className="text-base">Server Offline Operations & Conflicts</CardTitle>
            <CardDescription>
              Supervisor override (with Separation of Duties) required for stock or stale conflicts.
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
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="CONFLICT">CONFLICT</SelectItem>
                <SelectItem value="FAILED">FAILED</SelectItem>
                <SelectItem value="SYNCED">SYNCED</SelectItem>
                <SelectItem value="RESOLVED">RESOLVED</SelectItem>
                <SelectItem value="DISCARDED">DISCARDED</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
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
                    No offline operations recorded yet.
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
            <DialogTitle>Resolve Offline Conflict ({resolveTarget?.localOperationId})</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded bg-destructive/10 p-3 text-xs text-destructive">
              {resolveTarget?.errorMessage}
            </div>
            <div className="space-y-1.5">
              <Label>Resolution Strategy</Label>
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
                    Retry Checkout with Supervisor Override
                  </SelectItem>
                  <SelectItem value="ACCEPT_BACKORDER">Accept for Manual Backorder</SelectItem>
                  <SelectItem value="DISCARD">Discard Conflicted Operation</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Supervisor Approval ID (Optional UUID)</Label>
              <Input
                placeholder="Approved PosActionApproval UUID"
                value={approvalId}
                onChange={(e) => setApprovalId(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Resolution Notes</Label>
              <Textarea
                rows={2}
                placeholder="Document audit reason for supervisor decision..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => resolveMutation.mutate()}
              disabled={resolveMutation.isPending}
            >
              Confirm Resolution
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

