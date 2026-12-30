/**
 * Global Connectivity & Offline Sync Status Pill
 * Embedded in AppLayout's telemetry status strip.
 */

import React from 'react'
import { Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  CloudUpload,
  Lock,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useConnectivityStore } from '@/lib/pwa/connectivity'
import {
  getPendingOfflineCounts,
  runOfflineSyncCycle,
  useSyncOrchestratorStore,
} from '@/lib/pwa/sync-orchestrator'
import { useAuthStore } from '@/modules/auth/hooks/useAuth'
import { usePosOfflineQueueStore } from '@/modules/pos/stores/pos-offline-queue.store'
import { useStockCountOfflineStore } from '@/modules/stock-count/stores/stock-count-offline.store'
import { cn } from '@/lib/utils'

export function PwaStatusBar() {
  const { t } = useTranslation('pwa')
  const queryClient = useQueryClient()
  const status = useConnectivityStore((s) => s.status)
  const latencyMs = useConnectivityStore((s) => s.latencyMs)
  const isSyncing = useSyncOrchestratorStore((s) => s.isSyncing)
  const lastSyncedAt = useSyncOrchestratorStore((s) => s.lastSyncedAt)
  const activeCompanyId = useAuthStore(
    (s) => s.employeeProfile?.companyId ?? s.employeeProfile?.primaryBranchId ?? null
  )

  // Subscribe to queue stores so badge updates reactively
  usePosOfflineQueueStore((s) => s.operations)
  useStockCountOfflineStore((s) => s.queuedEntries)

  const counts = getPendingOfflineCounts(activeCompanyId)

  const handleManualSync = () => {
    void runOfflineSyncCycle({ queryClient, silent: false })
  }

  const statusConfig = (() => {
    if (isSyncing) {
      return {
        label: t('status.syncing', 'Syncing...'),
        icon: <RefreshCw className="h-3 w-3 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />,
        pillClass: 'border-[var(--status-blue-border)] bg-[var(--status-blue-bg)] text-[var(--status-blue-text)]',
      }
    }
    if (status === 'auth_required') {
      return {
        label: t('status.authRequired', 'Sign in to sync'),
        icon: <Lock className="h-3 w-3 text-[var(--status-rose-text)]" />,
        pillClass: 'border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-[var(--status-rose-text)]',
      }
    }
    if (status === 'offline') {
      return {
        label: t('status.offline', 'Offline Mode'),
        icon: <WifiOff className="h-3 w-3 text-[var(--status-amber-text)]" />,
        pillClass: 'border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]',
      }
    }
    if (status === 'reconnecting') {
      return {
        label: t('status.reconnecting', 'Reconnecting...'),
        icon: <RefreshCw className="h-3 w-3 animate-spin motion-reduce:animate-none text-[var(--status-blue-text)]" aria-hidden="true" />,
        pillClass: 'border-[var(--status-blue-border)] bg-[var(--status-blue-bg)] text-[var(--status-blue-text)]',
      }
    }
    return {
      label: t('status.online', 'Online'),
      icon: <Wifi className="h-3 w-3 text-[var(--status-emerald-text)]" />,
      pillClass:
        'border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] text-[var(--status-emerald-text)]',
    }
  })()

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${t('translation:common.a11y.syncStatusMenu', 'Connectivity and offline sync status')}: ${statusConfig.label}`}
          className={cn(
            'inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
            statusConfig.pillClass
          )}
        >
          {statusConfig.icon}
          <span>{statusConfig.label}</span>
          {counts.totalPending > 0 && (
            <span className="ms-0.5 inline-flex items-center gap-0.5 rounded-full bg-primary px-1.5 py-0 text-[9px] font-bold text-primary-foreground">
              <CloudUpload className="h-2.5 w-2.5" />
              {counts.totalPending}
            </span>
          )}
          {counts.posConflicts > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-destructive px-1.5 py-0 text-[9px] font-bold text-destructive-foreground">
              <AlertTriangle className="h-2.5 w-2.5" />
              {counts.posConflicts}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3 text-xs">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between border-b pb-2">
            <span className="font-semibold">{t('popover.title', 'PWA Sync & Offline Status')}</span>
            {status === 'online' && latencyMs !== null && (
              <span className="font-mono text-[10px] text-muted-foreground">{latencyMs}ms</span>
            )}
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{t('popover.posPending', 'Pending POS Ops')}</span>
              <span className="font-mono font-semibold">{counts.posPending}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {t('popover.stockCountPending', 'Pending Stock Counts')}
              </span>
              <span className="font-mono font-semibold">{counts.stockCountPending}</span>
            </div>
            {counts.posConflicts > 0 && (
              <div className="flex items-center justify-between text-destructive">
                <span>{t('popover.conflicts', 'POS Sync Conflicts')}</span>
                <span className="font-mono font-semibold">{counts.posConflicts}</span>
              </div>
            )}
            {lastSyncedAt && (
              <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-1">
                <span>{t('popover.lastSync', 'Last synced')}</span>
                <span className="font-mono">{new Date(lastSyncedAt).toLocaleTimeString()}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Button
              size="sm"
              className="h-7 flex-1 text-xs"
              disabled={isSyncing || status === 'offline' || counts.totalPending === 0}
              onClick={handleManualSync}
            >
              <RefreshCw className={cn('me-1.5 h-3 w-3', isSyncing && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
              {t('popover.syncNow', 'Sync Now')}
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" asChild>
              <Link to="/pos/offline-queue">{t('popover.openQueue', 'Queue')}</Link>
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
