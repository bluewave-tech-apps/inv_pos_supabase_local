import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { CheckSquare, PauseCircle, PlayCircle, StopCircle, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'

interface BulkListingActionBarProps {
  selectedCount: number
  isProcessing: boolean
  onBulkAction: (targetStatus: 'PUBLISHED' | 'UNPUBLISHED' | 'SUSPENDED') => void
  onClearSelection: () => void
}

export function BulkListingActionBar({
  selectedCount,
  isProcessing,
  onBulkAction,
  onClearSelection,
}: BulkListingActionBarProps) {
  const { t } = useTranslation('sales-channels')
  return (
    <AnimatePresence>
      {selectedCount > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-2.5 text-xs"
        >
          <div className="flex items-center gap-2 font-medium text-amber-900 dark:text-amber-100">
            <CheckSquare className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span>
              {t('listings.bulkBar.selectedCount', { count: selectedCount })}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PermissionGate permission="sales_channels.listings.bulk_publish">
              <Button
                size="sm"
                className="h-7 text-xs gap-1"
                disabled={isProcessing}
                onClick={() => onBulkAction('PUBLISHED')}
              >
                <PlayCircle className="h-3.5 w-3.5" />
                {t('actions.bulkPublish')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1"
                disabled={isProcessing}
                onClick={() => onBulkAction('UNPUBLISHED')}
              >
                <PauseCircle className="h-3.5 w-3.5" />
                {t('actions.bulkUnpublish')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1"
                disabled={isProcessing}
                onClick={() => onBulkAction('SUSPENDED')}
              >
                <StopCircle className="h-3.5 w-3.5" />
                {t('actions.bulkSuspend')}
              </Button>
            </PermissionGate>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs gap-1"
              disabled={isProcessing}
              onClick={onClearSelection}
            >
              <X className="h-3.5 w-3.5" />
              {t('listings.bulkBar.clear')}
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

