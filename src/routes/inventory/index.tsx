/**
 * Inventory Items Master Directory Route
 * Feature: 006-inventory-items-tracking
 */

import React from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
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
  const { t } = useTranslation()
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

  const { data, isLoading, isError, error } = useInventoryItemsQuery({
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
      toast.success(t('common.status.success', 'Item archived'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('inventory.archiveAlert'))
    }
  }

  return (
    <div className="space-y-4">
      {/* Page Title & Actions Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              {t('inventory.title')}
            </h1>
            <AirtableBadge variant="purple" dot={false}>
              {t('inventory.trackedItemsBadge', { count: data?.total ?? 0 })}
            </AirtableBadge>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('inventory.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/inventory/batches"
            className="inline-flex min-h-8 items-center gap-1.5 rounded border border-border bg-secondary px-3 py-1.5 text-xs text-foreground hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Layers className="h-3.5 w-3.5 text-[var(--status-purple-text)]" aria-hidden="true" />
            {t('inventory.batches')}
          </Link>
          <Link
            to="/inventory/serials"
            className="inline-flex min-h-8 items-center gap-1.5 rounded border border-border bg-secondary px-3 py-1.5 text-xs text-foreground hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Barcode className="h-3.5 w-3.5 text-[var(--status-teal-text)]" aria-hidden="true" />
            {t('inventory.serials')}
          </Link>
          <Link
            to="/inventory/movements"
            className="inline-flex min-h-8 items-center gap-1.5 rounded border border-border bg-secondary px-3 py-1.5 text-xs text-foreground hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Truck className="h-3.5 w-3.5 text-[var(--status-emerald-text)]" aria-hidden="true" />
            {t('inventory.movements')}
          </Link>
          <Button
            size="sm"
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-1.5 bg-primary text-primary-foreground hover:bg-primary-hover font-semibold text-xs h-8"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t('inventory.newItem')}
          </Button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-border bg-card p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={t('inventory.searchPlaceholder')}
              placeholder={t('inventory.searchPlaceholder')}
              className="ps-8 pe-8 h-8 text-xs bg-background border-border"
            />
            {search && (
              <button
                type="button"
                aria-label={t('common.clearSearch', 'Clear search')}
                onClick={() => setSearch('')}
                className="absolute end-1 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <select
            aria-label={t('inventory.allStatuses')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as InventoryItemStatus | 'ALL')}
            className="h-8 rounded border border-input bg-background px-2.5 text-xs text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="ALL">{t('inventory.allStatuses')}</option>
            <option value="ACTIVE">{t('inventory.statusActive')}</option>
            <option value="INACTIVE">{t('inventory.statusInactive')}</option>
            <option value="ARCHIVED">{t('inventory.statusArchived')}</option>
          </select>

          {(search || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-7 items-center gap-1 text-xs text-[var(--status-amber-text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1.5 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              {t('inventory.resetFilters')}
            </button>
          )}
        </div>

        <div className="text-[11px] font-mono text-muted-foreground">
          {t('inventory.ledgerDecoupled')}
        </div>
      </div>

      {isError && (
        <div role="alert" className="rounded-md border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-xs text-[var(--status-rose-text)]">
          {error instanceof Error ? error.message : t('common.status.failed', 'Failed to load inventory items.')}
        </div>
      )}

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
