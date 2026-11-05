/**
 * Global Serial Number Registry Route
 * Feature: 006-inventory-items-tracking (US6 / T056)
 */

import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Barcode } from 'lucide-react'
import { SerialRegistryTable } from '@/modules/inventory/components/SerialRegistryTable'

export const Route = createFileRoute('/inventory/serials')({
  component: InventorySerialsPage,
})

function InventorySerialsPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link
              to="/inventory"
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Inventory Directory
            </Link>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2 mt-1">
            <Barcode className="h-5 w-5 text-sky-400" />
            Serial Number Registry &amp; Lifecycle
          </h1>
          <p className="text-xs text-slate-400">
            Enterprise-wide unique unit identities, 6-stage lifecycle state management, and warranty tracking.
          </p>
        </div>
      </div>

      <SerialRegistryTable canManageSerials={true} />
    </div>
  )
}

