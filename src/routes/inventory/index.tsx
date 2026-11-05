/**
 * Inventory Items Master Directory Route
 * Feature: 006-inventory-items-tracking
 */

import React from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import {
  Plus,
  Search,
  Layers,
  Barcode,
  Truck,
  X,
  RotateCcw,
} from 'lucide-react'
import { useInventoryItemsStore } from '@/modules/inventory/stores/inventory-items.store'
import {
  useInventoryItemsQuery,
  useArchiveInventoryItemMutation,
} from '@/modules/inventory/queries/useInventoryItems'
import { InventoryItemsTable } from '@/modules/inventory/components/InventoryItemsTable'
import { InventoryItemForm } from '@/modules/inventory/components/InventoryItemForm'
import type { InventoryItemStatus } from '@/modules/inventory/schemas/inventory-item.schema'

export const Route = createFileRoute('/inventory/')({
  component: InventoryItemsDirectoryPage,
})

function InventoryItemsDirectoryPage() {
  const navigate = useNavigate()
  const {
    search,
    statusFilter,
    page,
    pageSize,
    sortBy,
    sortOrder,
    isCreateModalOpen,
    setSearch,
    setStatusFilter,
    setPage,
    setCreateModalOpen,
    resetFilters,
  } = useInventoryItemsStore()

  const { data, isLoading } = useInventoryItemsQuery({
    search: search || undefined,
    status: statusFilter === 'ALL' ? undefined : statusFilter,
    page,
    pageSize,
    sortBy,
    sortOrder,
  })

  const archiveMutation = useArchiveInventoryItemMutation()

  const handleArchive = async (item: { id: string; inventoryCode: string }) => {
    try {
      await archiveMutation.mutateAsync({
        id: item.id,
        changeReason: `Archived ${item.inventoryCode} from directory`,
      })
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to archive inventory item')
    }
  }

  return (
    <div className="space-y-4">
      {/* Page Title & Actions Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-white">
              Inventory Items &amp; Multi-Warehouse Tracking
            </h1>
            <AirtableBadge variant="purple" dot={false}>
              {data?.total ?? 0} Tracked Items
            </AirtableBadge>
          </div>
          <p className="text-xs text-slate-400">
            Authoritative master inventory catalog bound 1:1 to stockable variants, warehouse assignments, reorder rules, and batch/serial tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/inventory/batches"
            className="inline-flex items-center gap-1.5 rounded border border-[#222d42] bg-[#161d2c] px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1e2638]"
          >
            <Layers className="h-3.5 w-3.5 text-purple-400" />
            Batches &amp; Lots
          </Link>
          <Link
            to="/inventory/serials"
            className="inline-flex items-center gap-1.5 rounded border border-[#222d42] bg-[#161d2c] px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1e2638]"
          >
            <Barcode className="h-3.5 w-3.5 text-sky-400" />
            Serial Registry
          </Link>
          <Link
            to="/inventory/movements"
            className="inline-flex items-center gap-1.5 rounded border border-[#222d42] bg-[#161d2c] px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1e2638]"
          >
            <Truck className="h-3.5 w-3.5 text-emerald-400" />
            Movements Log
          </Link>
          <Button
            size="sm"
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-1.5 bg-amber-400 text-slate-950 hover:bg-amber-300 font-semibold text-xs h-8"
          >
            <Plus className="h-3.5 w-3.5" />
            New Inventory Item
          </Button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-[#222d42] bg-[#111622] p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-72">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inventory code, variant name, SKU..."
              className="pl-8 h-7 text-xs bg-[#0b0e14] border-[#222d42]"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2 top-2 text-slate-400 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as InventoryItemStatus | 'ALL')}
            className="h-7 rounded border border-[#222d42] bg-[#0b0e14] px-2.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
            <option value="ARCHIVED">ARCHIVED</option>
          </select>

          {(search || statusFilter !== 'ALL') && (
            <button
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs text-amber-400 hover:underline px-1.5"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        <div className="text-[11px] font-mono text-slate-400">
          Zero physical balances stored in item master &bull; Ledger-decoupled
        </div>
      </div>

      {/* Inventory Items Table */}
      <InventoryItemsTable
        items={data?.items ?? []}
        total={data?.total ?? 0}
        page={data?.page ?? page}
        pageSize={data?.pageSize ?? pageSize}
        totalPages={data?.totalPages ?? 1}
        isLoading={isLoading}
        onPageChange={setPage}
        onArchiveRequest={handleArchive}
      />

      {/* Create Inventory Item Dialog */}
      <InventoryItemForm
        open={isCreateModalOpen}
        onOpenChange={setCreateModalOpen}
        onCreated={(newItemId) => {
          navigate({ to: '/inventory/$itemId', params: { itemId: newItemId } })
        }}
      />
    </div>
  )
}
