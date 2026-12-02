/**
 * Global Batch & Lot Registry Route
 * Feature: 006-inventory-items-tracking (US5 / T049)
 */

import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Layers } from 'lucide-react'
import { BatchRegistryTable } from '@/modules/inventory/components/BatchRegistryTable'

export const Route = createFileRoute('/inventory/batches')({
  component: InventoryBatchesPage,
})

function InventoryBatchesPage() {
  const { t } = useTranslation()

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link
              to="/inventory"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('inventory.batchesPage.back')}
            </Link>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2 mt-1">
            <Layers className="h-5 w-5 text-purple-400" />
            {t('inventory.batchesPage.title')}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t('inventory.batchesPage.subtitle')}
          </p>
        </div>
      </div>

      <BatchRegistryTable canManageBatches={true} />
    </div>
  )
}

