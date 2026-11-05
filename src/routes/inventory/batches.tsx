/**
 * Global Batch & Lot Registry Route
 * Feature: 006-inventory-items-tracking (US5 / T049)
 */

import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Layers } from 'lucide-react'
import { BatchRegistryTable } from '@/modules/inventory/components/BatchRegistryTable'

export const Route = createFileRoute('/inventory/batches')({
  component: InventoryBatchesPage,
})

function InventoryBatchesPage() {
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
            <Layers className="h-5 w-5 text-purple-400" />
            Batch &amp; Lot Master Registry
          </h1>
          <p className="text-xs text-slate-400">
            Enterprise lot traceability, expiration countdowns, quarantine controls, and FEFO/FIFO issue governance.
          </p>
        </div>
      </div>

      <BatchRegistryTable canManageBatches={true} />
    </div>
  )
}

