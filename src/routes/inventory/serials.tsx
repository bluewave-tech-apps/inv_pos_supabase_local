/**
 * Global Serial Number Registry Route
 * Feature: 006-inventory-items-tracking (US6 / T056)
 */

import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Barcode } from 'lucide-react'
import { SerialRegistryTable } from '@/modules/inventory/components/SerialRegistryTable'

export const Route = createFileRoute('/inventory/serials')({
  component: InventorySerialsPage,
})

function InventorySerialsPage() {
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
              {t('inventory.serialsPage.back')}
            </Link>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2 mt-1">
            <Barcode className="h-5 w-5 text-sky-400" />
            {t('inventory.serialsPage.title')}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t('inventory.serialsPage.subtitle')}
          </p>
        </div>
      </div>

      <SerialRegistryTable canManageSerials={true} />
    </div>
  )
}

