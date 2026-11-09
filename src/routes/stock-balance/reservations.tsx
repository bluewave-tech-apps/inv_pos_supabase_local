/**
 * Stock Reservations Management Route View
 * Feature: 007-stock-balance-engine
 */

import React, { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  BookmarkPlus,
  RefreshCw,
  Hourglass,
  SlidersHorizontal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StockBalanceLayout } from '@/modules/stock-balance/components/layout/StockBalanceLayout'
import {
  StockReservationTable,
  type ReservationRowData,
} from '@/modules/stock-balance/components/stock-reservations/StockReservationTable'
import { CreateReservationModal } from '@/modules/stock-balance/components/stock-reservations/CreateReservationModal'
import { FulfillReservationModal } from '@/modules/stock-balance/components/stock-reservations/FulfillReservationModal'
import {
  listStockReservationsServerFn,
  expireOverdueReservationsServerFn,
  releaseStockReservationServerFn,
} from '@/modules/stock-balance/api/stock-reservations.server'
import { listWarehousesForStockServerFn } from '@/modules/stock-balance/api/stock-transactions.server'

export const Route = createFileRoute('/stock-balance/reservations')({
  component: StockReservationsPage,
})

function StockReservationsPage() {
  const { t } = useTranslation()
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [refTypeFilter, setRefTypeFilter] = useState<string>('')
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [fulfillTarget, setFulfillTarget] = useState<ReservationRowData | null>(null)
  const [isExpiring, setIsExpiring] = useState(false)

  const {
    data: resData,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['stock-reservations', statusFilter, refTypeFilter],
    queryFn: () =>
      listStockReservationsServerFn({
        data: {
          status: statusFilter || undefined,
          referenceType: refTypeFilter || undefined,
        },
      }),
  })

  const { data: warehouses = [] } = useQuery<Array<{ id: string; name: string; warehouseCode: string }>>({
    queryKey: ['stock-warehouses-dropdown'],
    queryFn: () => listWarehousesForStockServerFn(),
  })

  const handleExpireOverdue = async () => {
    setIsExpiring(true)
    try {
      await expireOverdueReservationsServerFn()
      await refetch()
    } finally {
      setIsExpiring(false)
    }
  }

  const handleRelease = async (res: ReservationRowData) => {
    if (!confirm(`Are you sure you want to release all reserved stock for reservation #${res.reservationNumber}?`)) {
      return
    }
    await releaseStockReservationServerFn({
      data: {
        reservationId: res.id,
        reason: 'User manual release from reservations table',
      },
    })
    await refetch()
  }

  const actions = (
    <>
      <Button variant="outline" size="sm" onClick={handleExpireOverdue} disabled={isExpiring}>
        <Hourglass className={`w-4 h-4 mr-1.5 ${isExpiring ? 'animate-spin' : ''}`} />
        {t('stockBalance.expireOverdue', 'Expire Overdue')}
      </Button>

      <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
        <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
        {t('common.refresh', 'Refresh')}
      </Button>

      <Button
        size="sm"
        onClick={() => setIsCreateOpen(true)}
        className="bg-amber-400 text-slate-950 hover:bg-amber-300 font-semibold text-xs"
      >
        <BookmarkPlus className="w-4 h-4 mr-1.5" />
        {t('stockBalance.newReservation', 'New Reservation')}
      </Button>
    </>
  )

  return (
    <StockBalanceLayout
      title={t('stockBalance.reservationsTitle', 'Stock Reservations')}
      description={t(
        'stockBalance.reservationsSubtitle',
        'Time-bounded inventory allocations for orders with automated expiration and fulfillment tracking.'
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="PARTIALLY_FULFILLED">PARTIALLY FULFILLED</option>
            <option value="FULFILLED">FULFILLED</option>
            <option value="PARTIALLY_RELEASED">PARTIALLY RELEASED</option>
            <option value="RELEASED">RELEASED</option>
            <option value="EXPIRED">EXPIRED</option>
          </select>

          <select
            className="h-8 px-2.5 rounded-md border text-xs bg-background"
            value={refTypeFilter}
            onChange={(e) => setRefTypeFilter(e.target.value)}
          >
            <option value="">All Reference Types</option>
            <option value="POS_ORDER">POS Order</option>
            <option value="SALES_ORDER">Sales Order</option>
            <option value="TRANSFER_ORDER">Transfer Order</option>
            <option value="MANUAL">Manual</option>
          </select>
        </div>

        {/* Reservations Table */}
        <StockReservationTable
          reservations={resData?.data ?? []}
          isLoading={isLoading}
          onFulfill={(res) => setFulfillTarget(res)}
          onRelease={handleRelease}
        />

        {/* Create Modal */}
        <CreateReservationModal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          onSuccess={() => refetch()}
          warehouses={warehouses}
        />

        {/* Fulfill Modal */}
        <FulfillReservationModal
          reservation={fulfillTarget}
          isOpen={Boolean(fulfillTarget)}
          onClose={() => setFulfillTarget(null)}
          onSuccess={() => refetch()}
        />
      </div>
    </StockBalanceLayout>
  )
}
