/**
 * Stock Reconciliation & Cycle Count Auditing Route View
 * Feature: 007-stock-balance-engine
 */

import React, { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  RefreshCw,
  Plus,
  SlidersHorizontal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StockBalanceLayout } from '@/modules/stock-balance/components/layout/StockBalanceLayout'
import { listStockReconciliationsServerFn } from '@/modules/stock-balance/api/stock-reconciliations.server'
import { listWarehousesForStockServerFn } from '@/modules/stock-balance/api/stock-transactions.server'
import { StockReconciliationTable } from '@/modules/stock-balance/components/stock-reconciliation/StockReconciliationTable'
import { StartReconciliationModal } from '@/modules/stock-balance/components/stock-reconciliation/StartReconciliationModal'
import { DiscrepancyResolutionModal } from '@/modules/stock-balance/components/stock-reconciliation/DiscrepancyResolutionModal'
import type { ReconciliationDTO } from '@/modules/stock-balance/types/stock-balance.types'

export const Route = createFileRoute('/stock-balance/reconciliation')({
  component: StockReconciliationPage,
})

function StockReconciliationPage() {
  const { t } = useTranslation()
  const [warehouseFilter, setWarehouseFilter] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('')

  const [isStartOpen, setIsStartOpen] = useState<boolean>(false)
  const [resolutionTarget, setResolutionTarget] = useState<ReconciliationDTO | null>(null)

  const {
    data: reconResponse,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['stock-reconciliations', warehouseFilter, statusFilter],
    queryFn: () =>
      listStockReconciliationsServerFn({
        data: {
          warehouseId: warehouseFilter || undefined,
          status: statusFilter || undefined,
        },
      }),
  })

  const { data: warehouses = [] } = useQuery<Array<{ id: string; name: string; warehouseCode: string }>>({
    queryKey: ['stock-warehouses-dropdown'],
    queryFn: () => listWarehousesForStockServerFn(),
  })

  const reconciliations = reconResponse?.data ?? []

  const actions = (
    <>
      <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
        <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
        {t('common.refresh', 'Refresh')}
      </Button>

      <Button
        size="sm"
        onClick={() => setIsStartOpen(true)}
        className="bg-primary text-primary-foreground hover:bg-primary-hover font-semibold text-xs"
      >
        <Plus className="w-4 h-4 mr-1.5" />
        {t('stockBalance.startAuditRun', 'Start Audit Run')}
      </Button>
    </>
  )

  return (
    <StockBalanceLayout
      title={t('stockBalance.reconciliationTitle', 'Stock Reconciliation & Cycle Counts')}
      description={t(
        'stockBalance.reconciliationSubtitle',
        'Continuous balance-to-ledger discrepancy detection and auditable cycle count reconciliation.'
      )}
      actions={actions}
    >
      <div className="space-y-6">
        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-3 p-3 bg-muted/40 rounded-lg border">
          <SlidersHorizontal className="w-4 h-4 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground">Filters:</span>

          <select
            className="h-8 px-2.5 rounded-md border text-xs bg-background"
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
          >
            <option value="">All Warehouses</option>
            {warehouses.map((wh) => (
              <option key={wh.id} value={wh.id}>
                {wh.name} ({wh.warehouseCode})
              </option>
            ))}
          </select>

          <select
            className="h-8 px-2.5 rounded-md border text-xs bg-background"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Audit Statuses</option>
            <option value="BALANCED">BALANCED</option>
            <option value="DISCREPANCY_DETECTED">DISCREPANCY DETECTED</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="IN_PROGRESS">IN PROGRESS</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        </div>

        {/* Reconciliations Table */}
        <StockReconciliationTable
          reconciliations={reconciliations}
          isLoading={isLoading}
          onSelectReconciliation={(recon) => {
            if (recon.status === 'DISCREPANCY_DETECTED') {
              setResolutionTarget(recon)
            }
          }}
          onResolveDiscrepancy={(recon) => setResolutionTarget(recon)}
        />

        {/* Modals */}
        <StartReconciliationModal
          isOpen={isStartOpen}
          onClose={() => setIsStartOpen(false)}
          onSuccess={() => refetch()}
          warehouses={warehouses}
        />

        <DiscrepancyResolutionModal
          isOpen={!!resolutionTarget}
          onClose={() => setResolutionTarget(null)}
          onSuccess={() => refetch()}
          reconciliation={resolutionTarget}
        />
      </div>
    </StockBalanceLayout>
  )
}
