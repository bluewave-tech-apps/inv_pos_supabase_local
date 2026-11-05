/**
 * Perpetual Inventory Ledger Audit Route View
 * Feature: 007-stock-balance-engine
 */

import React, { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  RefreshCw,
  Search,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { StockBalanceLayout } from '@/modules/stock-balance/components/layout/StockBalanceLayout'
import { getInventoryLedgerEntriesServerFn } from '@/modules/stock-balance/api/inventory-ledger.server'
import { InventoryLedgerTable } from '@/modules/stock-balance/components/inventory-ledger/InventoryLedgerTable'
import { HistoricalReconstructionDialog } from '@/modules/stock-balance/components/inventory-ledger/HistoricalReconstructionDialog'
import type { InventoryLedgerEntryDTO } from '@/modules/stock-balance/types/stock-balance.types'

export const Route = createFileRoute('/stock-balance/ledger')({
  component: InventoryLedgerPage,
})

function InventoryLedgerPage() {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')
  const [cursor, setCursor] = useState<string | undefined>(undefined)
  const [accumulatedEntries, setAccumulatedEntries] = useState<InventoryLedgerEntryDTO[]>([])

  // Reconstruction modal state
  const [isReconstructionOpen, setIsReconstructionOpen] = useState(false)
  const [reconstructionTarget, setReconstructionTarget] = useState<{
    inventoryItemId: string
    warehouseId: string
    inventoryCode?: string
    itemName?: string
    warehouseName?: string
    timestamp?: string
  } | null>(null)

  const {
    data: ledgerRes,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['inventory-ledger', search, directionFilter, statusFilter, fromDate, toDate, cursor],
    queryFn: async () => {
      const res = await getInventoryLedgerEntriesServerFn({
        data: {
          search: search || undefined,
          direction: directionFilter === 'ALL' ? undefined : directionFilter,
          stockStatus: statusFilter === 'ALL' ? undefined : (statusFilter as any),
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          cursor: cursor || undefined,
          pageSize: 50,
        },
      })

      if (!cursor) {
        setAccumulatedEntries(res.data)
      } else {
        setAccumulatedEntries((prev) => [...prev, ...res.data])
      }
      return res
    },
  })

  const handleRefresh = () => {
    setCursor(undefined)
    refetch()
  }

  const handleFilterChange = () => {
    setCursor(undefined)
    refetch()
  }

  const handleLoadMore = () => {
    if (ledgerRes?.nextCursor) {
      setCursor(ledgerRes.nextCursor)
    }
  }

  const handleReconstructAudit = (entry: InventoryLedgerEntryDTO) => {
    setReconstructionTarget({
      inventoryItemId: entry.inventoryItemId,
      warehouseId: entry.warehouseId,
      inventoryCode: entry.inventoryCode,
      itemName: entry.itemName,
      warehouseName: entry.warehouseName,
      timestamp: entry.transactionDate,
    })
    setIsReconstructionOpen(true)
  }

  const actions = (
    <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading}>
      <RefreshCw className={`h-4 w-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
      {t('common.refresh', 'Refresh')}
    </Button>
  )

  return (
    <StockBalanceLayout
      title={t('stockBalance.ledgerTitle', 'Perpetual Inventory Ledger')}
      description={t(
        'stockBalance.ledgerSubtitle',
        'Complete chronological audit trail of all warehouse stock movements with point-in-time reconstruction.'
      )}
      actions={actions}
    >
      <div className="space-y-6">
        {/* Filter Toolbar */}
        <div className="rounded-lg border bg-card p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by transaction #, SKU, or item name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleFilterChange()}
                className="pl-9"
              />
            </div>

            <select
              className="h-9 px-3 rounded-md border text-xs bg-background"
              value={directionFilter}
              onChange={(e) => {
                setDirectionFilter(e.target.value as any)
                setCursor(undefined)
              }}
            >
              <option value="ALL">All Directions</option>
              <option value="IN">Inbound (IN)</option>
              <option value="OUT">Outbound (OUT)</option>
            </select>

            <select
              className="h-9 px-3 rounded-md border text-xs bg-background"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setCursor(undefined)
              }}
            >
              <option value="ALL">All Statuses</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="IN_TRANSIT">IN TRANSIT</option>
              <option value="QUARANTINED">QUARANTINED</option>
              <option value="DAMAGED">DAMAGED</option>
            </select>

            <div className="flex gap-2">
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value)
                  setCursor(undefined)
                }}
                title="From Date"
              />
              <Input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value)
                  setCursor(undefined)
                }}
                title="To Date"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <InventoryLedgerTable
          entries={accumulatedEntries}
          isLoading={isLoading}
          hasMore={!!ledgerRes?.nextCursor}
          onLoadMore={handleLoadMore}
          onReconstructAudit={handleReconstructAudit}
        />

        {/* Historical Reconstruction Dialog */}
        <HistoricalReconstructionDialog
          open={isReconstructionOpen}
          onOpenChange={setIsReconstructionOpen}
          initialItem={reconstructionTarget}
        />
      </div>
    </StockBalanceLayout>
  )
}
