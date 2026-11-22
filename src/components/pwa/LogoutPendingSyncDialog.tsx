/**
 * Pre-Logout Warning Dialog when Unsynced Offline Operations Exist
 *
 * Explains that read caches will be purged immediately on logout while
 * unsynced POS/Stock Count queues remain safely scoped on this device.
 */

import React, { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CloudUpload, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useConnectivityStore } from '@/lib/pwa/connectivity'
import { runOfflineSyncCycle } from '@/lib/pwa/sync-orchestrator'

interface LogoutPendingSyncDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  pendingCount: number
  onConfirmLogout: () => Promise<void>
}

export function LogoutPendingSyncDialog({
  open,
  onOpenChange,
  pendingCount,
  onConfirmLogout,
}: LogoutPendingSyncDialogProps) {
  const { t } = useTranslation('pwa')
  const queryClient = useQueryClient()
  const connectivityStatus = useConnectivityStore((s) => s.status)
  const [isBusy, setIsBusy] = useState(false)

  const handleSyncAndLogout = async () => {
    setIsBusy(true)
    try {
      await runOfflineSyncCycle({ queryClient, silent: false })
      await onConfirmLogout()
      onOpenChange(false)
    } finally {
      setIsBusy(false)
    }
  }

  const handleLogoutKeepQueue = async () => {
    setIsBusy(true)
    try {
      await onConfirmLogout()
      onOpenChange(false)
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5" />
            {t('logoutWarning.title', 'Unsynced Offline Operations')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'logoutWarning.description',
              'You have {{count}} unsynced POS or Stock Count operation(s). Signing out will immediately clear cached catalogs and query data, while keeping your unsynced queue safely stored on this device for this terminal.',
              { count: pendingCount }
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col gap-2 sm:flex-row">
          {connectivityStatus === 'online' && (
            <Button
              type="button"
              disabled={isBusy}
              onClick={handleSyncAndLogout}
              className="gap-1.5"
            >
              <CloudUpload className="h-4 w-4" />
              {t('logoutWarning.syncAndLogout', 'Sync Now & Sign Out')}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={handleLogoutKeepQueue}
            className="gap-1.5"
          >
            <LogOut className="h-4 w-4" />
            {t('logoutWarning.logoutKeepQueue', 'Sign Out & Keep Queue')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
