import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, RefreshCw, Monitor } from 'lucide-react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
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
      title: i18n.t('pos:adminSeo.terminalsListTitle'),
      description: i18n.t('pos:adminSeo.terminalsListDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosTerminalsListPage,
})

function PosTerminalsListPage() {
  const { t } = useTranslation('pos')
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
      setFeedback(t('adminRoutes.terminals.statusUpdated'))
      await queryClient.invalidateQueries({ queryKey: ['pos-admin-terminals'] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (terminal: PosTerminalDto) =>
      softDeleteDraftTerminalServerFn({
        data: { terminalId: terminal.id, reason: t('adminRoutes.terminals.deleteDraftReason') },
      }),
    onSuccess: async () => {
      setFeedback(t('adminRoutes.terminals.draftRemoved'))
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
              {t('adminRoutes.terminals.listTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('adminRoutes.terminals.listSubtitle')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              <RefreshCw className="me-1.5 h-4 w-4" />
              {t('adminRoutes.common.refresh')}
            </Button>
            <PermissionGate permission="pos.terminal.create">
              <Button size="sm" asChild>
                <Link to="/pos/admin/terminals/create">
                  <Plus className="me-1.5 h-4 w-4" />
                  {t('adminRoutes.terminals.newTerminal')}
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
            <Search className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-muted-foreground" />
            <Input
              className="ps-9"
              placeholder={t('adminRoutes.terminals.searchPlaceholder')}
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
            <option value="">{t('adminRoutes.terminals.allStatuses')}</option>
            <option value="DRAFT">{t('adminRoutes.terminals.terminalStatuses.DRAFT')}</option>
            <option value="ACTIVE">{t('adminRoutes.terminals.terminalStatuses.ACTIVE')}</option>
            <option value="INACTIVE">{t('adminRoutes.terminals.terminalStatuses.INACTIVE')}</option>
            <option value="MAINTENANCE">{t('adminRoutes.terminals.terminalStatuses.MAINTENANCE')}</option>
            <option value="SUSPENDED">{t('adminRoutes.terminals.terminalStatuses.SUSPENDED')}</option>
            <option value="DECOMMISSIONED">
              {t('adminRoutes.terminals.terminalStatuses.DECOMMISSIONED')}
            </option>
          </select>
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            value={terminalType}
            onChange={(e) => {
              setTerminalType(e.target.value as PosTerminalType | '')
              setPage(1)
            }}
          >
            <option value="">{t('adminRoutes.terminals.allTypes')}</option>
            <option value="COUNTER">{t('adminRoutes.terminals.terminalTypes.COUNTER')}</option>
            <option value="MOBILE">{t('adminRoutes.terminals.terminalTypes.MOBILE')}</option>
            <option value="TABLET">{t('adminRoutes.terminals.terminalTypes.TABLET')}</option>
            <option value="SELF_SERVICE">
              {t('adminRoutes.terminals.terminalTypes.SELF_SERVICE')}
            </option>
          </select>
        </div>

        {isLoading ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            {t('adminRoutes.terminals.loadingList')}
          </div>
        ) : (
          <PosTerminalsTable
            terminals={data?.items ?? []}
            onOpenStatusDialog={(item) => setStatusTarget(item)}
            onDeleteDraft={(item) => void deleteMutation.mutateAsync(item)}
          />
        )}

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {t('adminRoutes.terminals.paginationSummary', {
                page: data.page,
                totalPages: data.totalPages,
                total: data.total,
              })}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t('adminRoutes.common.previous')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('adminRoutes.common.next')}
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

