/**
 * Stock Reservations Management Route View
 * Feature: 007-stock-balance-engine (US4 / T035)
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Bookmark,
  BookmarkPlus,
  RefreshCw,
  Clock,
  ArrowLeft,
  Hourglass,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  listStockReservationsServerFn,
  expireOverdueReservationsServerFn,
  releaseStockReservationServerFn,
} from '@/modules/inventory/api/stock-reservations.server';
import {
  StockReservationTable,
  type ReservationRowData,
} from '@/modules/inventory/components/stock-reservations/StockReservationTable';
import { CreateReservationModal } from '@/modules/inventory/components/stock-reservations/CreateReservationModal';
import { FulfillReservationModal } from '@/modules/inventory/components/stock-reservations/FulfillReservationModal';

export const Route = createFileRoute('/inventory/stock/reservations')({
  component: StockReservationsPage,
});

export function StockReservationsPage() {
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [refTypeFilter, setRefTypeFilter] = useState<string>('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [fulfillTarget, setFulfillTarget] = useState<ReservationRowData | null>(null);
  const [isExpiring, setIsExpiring] = useState(false);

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
  });

  const handleExpireOverdue = async () => {
    setIsExpiring(true);
    try {
      await expireOverdueReservationsServerFn();
      await refetch();
    } finally {
      setIsExpiring(false);
    }
  };

  const handleRelease = async (res: ReservationRowData) => {
    if (!confirm(`Are you sure you want to release all reserved stock for reservation #${res.reservationNumber}?`)) {
      return;
    }
    await releaseStockReservationServerFn({
      data: {
        reservationId: res.id,
        reason: 'User manual release from reservations table',
      },
    });
    await refetch();
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              to="/inventory"
              className="text-muted-foreground hover:text-foreground inline-flex items-center text-sm"
            >
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Inventory
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Stock Reservations</h1>
          <p className="text-sm text-muted-foreground">
            Time-bounded inventory allocations for orders with automated 60-second expiration.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExpireOverdue} disabled={isExpiring}>
            <Hourglass className={`w-4 h-4 mr-1.5 ${isExpiring ? 'animate-spin' : ''}`} />
            Expire Overdue
          </Button>

          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          <Button onClick={() => setIsCreateOpen(true)}>
            <BookmarkPlus className="w-4 h-4 mr-1.5" />
            New Reservation
          </Button>
        </div>
      </div>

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
      />

      {/* Fulfill Modal */}
      <FulfillReservationModal
        reservation={fulfillTarget}
        isOpen={Boolean(fulfillTarget)}
        onClose={() => setFulfillTarget(null)}
        onSuccess={() => refetch()}
      />
    </div>
  );
}

export default StockReservationsPage;

