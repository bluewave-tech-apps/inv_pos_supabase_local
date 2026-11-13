import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, RefreshCw, Monitor } from 'lucide-react'
import { motion } from 'framer-motion'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard, PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  listAdminTerminalsServerFn,
  transitionTerminalStatusServerFn,
  softDeleteDraftTerminalServerFn,
} from '@/modules/pos/api/pos-terminals.api'
import type { PosTerminalDto, PosTerminalStatus, PosTerminalType } from '@/modules/pos/types/pos.types'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosTerminalsTable } from '@/modules/pos/components/admin/PosTerminalsTable'
import { PosTerminalStatusDialog } from '@/modules/pos/components/admin/PosTerminalStatusDialog'

export const Route = createFileRoute('/pos/admin/terminals/')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Terminals',
      description: 'Manage store POS terminals, lifecycle states, and warehouse assignments.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosTerminalsListPage,
})

function PosTerminalsListPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<PosTerminalStatus | ''>('')
  const [terminalType, setTerminalType] = useState<PosTerminalType | ''>('')
  const [page, setPage] = useState(1)
  const [statusTarget, setStatusTarget] = useState<PosTerminalDto | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['pos-admin-terminals', search, status, terminalType, page],
    queryFn: () =>
      listAdminTerminalsServerFn({
        data: {
          search: search || undefined,
          status: status || undefined,
          terminalType: terminalType || undefined,
          page,
          pageSize: 20,
          sortBy: 'terminalCode',
          sortDir: 'asc',
        },
      }),
  })

  const statusMutation = useMutation({
    mutationFn: ({
      terminalId,
      targetStatus,
      reason,
    }: {
      terminalId: string
      targetStatus: PosTerminalStatus
      reason: string
    }) =>
      transitionTerminalStatusServerFn({
        data: { terminalId, targetStatus, reason: reason || undefined },
      }),
    onSuccess: async () => {
      setStatusTarget(null)
      setFeedback('Terminal lifecycle status updated.')
      await queryClient.invalidateQueries({ queryKey: ['pos-admin-terminals'] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (terminal: PosTerminalDto) =>
      softDeleteDraftTerminalServerFn({
        data: { terminalId: terminal.id, reason: 'Deleted unused draft terminal from admin list' },
      }),
    onSuccess: async () => {
      setFeedback('Draft terminal removed.')
      await queryClient.invalidateQueries({ queryKey: ['pos-admin-terminals'] })
    },
  })

  return (
    <ScreenGuard screenKey="pos.admin.terminals.list">
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6 p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
              <Monitor className="h-6 w-6 text-amber-400" />
              POS Terminals Directory
            </h1>
            <p className="text-sm text-muted-foreground">
              Configure store terminals, inventory policies, hardware peripherals, and lifecycle state.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Refresh
            </Button>
            <PermissionGate permission="pos.terminal.create">
              <Button size="sm" asChild>
                <Link to="/pos/admin/terminals/create">
                  <Plus className="mr-1.5 h-4 w-4" />
                  New Terminal
                </Link>
              </Button>
            </PermissionGate>
          </div>
        </div>

        {feedback && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300">
            {feedback}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search code, terminal name, or store..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as PosTerminalStatus | '')
              setPage(1)
            }}
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">DRAFT</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
            <option value="MAINTENANCE">MAINTENANCE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="DECOMMISSIONED">DECOMMISSIONED</option>
          </select>
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            value={terminalType}
            onChange={(e) => {
              setTerminalType(e.target.value as PosTerminalType | '')
              setPage(1)
            }}
          >
            <option value="">All Types</option>
            <option value="COUNTER">COUNTER</option>
            <option value="MOBILE">MOBILE</option>
            <option value="TABLET">TABLET</option>
            <option value="SELF_SERVICE">SELF_SERVICE</option>
          </select>
        </div>

        {isLoading ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            Loading POS terminals...
          </div>
        ) : (
          <PosTerminalsTable
            terminals={data?.items ?? []}
            onOpenStatusDialog={(t) => setStatusTarget(t)}
            onDeleteDraft={(t) => void deleteMutation.mutateAsync(t)}
          />
        )}

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Page {data.page} of {data.totalPages} ({data.total} terminals)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}

        <PosTerminalStatusDialog
          terminal={statusTarget}
          open={Boolean(statusTarget)}
          onOpenChange={(open) => {
            if (!open) setStatusTarget(null)
          }}
          isSubmitting={statusMutation.isPending}
          onConfirm={async (terminalId, targetStatus, reason) => {
            await statusMutation.mutateAsync({ terminalId, targetStatus, reason })
          }}
        />
      </motion.div>
    </ScreenGuard>
  )
}

