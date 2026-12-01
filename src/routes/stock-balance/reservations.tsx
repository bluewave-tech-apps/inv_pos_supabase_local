/**
 * Stock Reservations Management Route View
 * Feature: 007-stock-balance-engine
 */

import React, { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertTriangle,
  BookmarkPlus,
  Hourglass,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { StockBalanceLayout } from "@/modules/stock-balance/components/layout/StockBalanceLayout";
import {
  StockReservationTable,
  type ReservationRowData,
} from "@/modules/stock-balance/components/stock-reservations/StockReservationTable";
import { CreateReservationModal } from "@/modules/stock-balance/components/stock-reservations/CreateReservationModal";
import { FulfillReservationModal } from "@/modules/stock-balance/components/stock-reservations/FulfillReservationModal";
import { ReservationDetailModal } from "@/modules/stock-balance/components/stock-reservations/ReservationDetailModal";
import {
  listStockReservationsServerFn,
  expireOverdueReservationsServerFn,
  releaseStockReservationServerFn,
} from "@/modules/stock-balance/api/stock-reservations.server";
import { listWarehousesForStockServerFn } from "@/modules/stock-balance/api/stock-transactions.server";

export const Route = createFileRoute("/stock-balance/reservations")({
  component: StockReservationsPage,
});

function StockReservationsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [refTypeFilter, setRefTypeFilter] = useState<string>("ALL");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [viewTarget, setViewTarget] = useState<ReservationRowData | null>(null);
  const [fulfillTarget, setFulfillTarget] = useState<ReservationRowData | null>(
    null,
  );
  const [releaseTarget, setReleaseTarget] = useState<ReservationRowData | null>(
    null,
  );
  const [tableReleaseReason, setTableReleaseReason] = useState("");
  const [isReleasingFromTable, setIsReleasingFromTable] = useState(false);
  const [isExpiring, setIsExpiring] = useState(false);

  const {
    data: resData,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["stock-reservations", statusFilter, refTypeFilter],
    queryFn: () =>
      listStockReservationsServerFn({
        data: {
          status: statusFilter !== "ALL" ? statusFilter : undefined,
          referenceType: refTypeFilter !== "ALL" ? refTypeFilter : undefined,
        },
      }),
  });

  const { data: warehouses = [] } = useQuery<
    Array<{ id: string; name: string; warehouseCode: string }>
  >({
    queryKey: ["stock-warehouses-dropdown"],
    queryFn: () => listWarehousesForStockServerFn(),
  });

  const refreshReservations = async () => {
    await Promise.all([
      refetch(),
      queryClient.invalidateQueries({ queryKey: ["stock-reservation-detail"] }),
      queryClient.invalidateQueries({ queryKey: ["stock-availability"] }),
    ]);
  };

  const handleExpireOverdue = async () => {
    setIsExpiring(true);
    try {
      await expireOverdueReservationsServerFn();
      await refreshReservations();
      toast.success("Expired overdue stock reservations.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to expire overdue reservations.");
    } finally {
      setIsExpiring(false);
    }
  };

  const executeRelease = async (res: ReservationRowData, reason?: string) => {
    await releaseStockReservationServerFn({
      data: {
        reservationId: res.id,
        reason: reason || "User manual release",
      },
    });
    await refreshReservations();
    toast.success(`Released reserved stock for #${res.reservationNumber}`);
  };

  const handleConfirmTableRelease = async () => {
    if (!releaseTarget) return;
    setIsReleasingFromTable(true);
    try {
      await executeRelease(
        releaseTarget,
        tableReleaseReason.trim() || undefined,
      );
      setReleaseTarget(null);
      setTableReleaseReason("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to release reservation.");
    } finally {
      setIsReleasingFromTable(false);
    }
  };

  const actions = (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={handleExpireOverdue}
        disabled={isExpiring}
      >
        <Hourglass
          className={`w-4 h-4 mr-1.5 ${isExpiring ? "animate-spin" : ""}`}
        />
        {t("stockBalance.expireOverdue", "Expire Overdue")}
      </Button>

      <Button
        variant="outline"
        size="sm"
        onClick={() => refetch()}
        disabled={isLoading}
      >
        <RefreshCw
          className={`w-4 h-4 mr-1.5 ${isLoading ? "animate-spin" : ""}`}
        />
        {t("common.refresh", "Refresh")}
      </Button>

      <Button
        size="sm"
        onClick={() => setIsCreateOpen(true)}
        className="font-semibold text-xs"
      >
        <BookmarkPlus className="w-4 h-4 mr-1.5" />
        {t("stockBalance.newReservation", "New Reservation")}
      </Button>
    </>
  );

  return (
    <StockBalanceLayout
      title={t("stockBalance.reservationsTitle", "Stock Reservations")}
      description={t(
        "stockBalance.reservationsSubtitle",
        "Time-bounded inventory allocations for orders with automated expiration and fulfillment tracking.",
      )}
      actions={actions}
    >
      <div className="space-y-6">
        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-3 p-3 bg-muted/40 rounded-lg border">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters:</span>
          </div>

          <div className="w-full sm:w-48">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="ACTIVE">ACTIVE</SelectItem>
                <SelectItem value="PARTIALLY_FULFILLED">
                  PARTIALLY FULFILLED
                </SelectItem>
                <SelectItem value="FULFILLED">FULFILLED</SelectItem>
                <SelectItem value="PARTIALLY_RELEASED">
                  PARTIALLY RELEASED
                </SelectItem>
                <SelectItem value="RELEASED">RELEASED</SelectItem>
                <SelectItem value="EXPIRED">EXPIRED</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="w-full sm:w-48">
            <Select value={refTypeFilter} onValueChange={setRefTypeFilter}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="All Reference Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Reference Types</SelectItem>
                <SelectItem value="POS_ORDER">POS Order</SelectItem>
                <SelectItem value="SALES_ORDER">Sales Order</SelectItem>
                <SelectItem value="TRANSFER_ORDER">Transfer Order</SelectItem>
                <SelectItem value="MANUAL">Manual</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Reservations Table */}
        <StockReservationTable
          reservations={resData?.data ?? []}
          isLoading={isLoading}
          onView={(res) => setViewTarget(res)}
          onFulfill={(res) => setFulfillTarget(res)}
          onRelease={(res) => {
            setTableReleaseReason("");
            setReleaseTarget(res);
          }}
        />

        {/* View Details Modal */}
        <ReservationDetailModal
          reservation={viewTarget}
          isOpen={Boolean(viewTarget)}
          onClose={() => setViewTarget(null)}
          onFulfill={(res) => {
            setViewTarget(null);
            setFulfillTarget(res);
          }}
          onRelease={async (res, reason) => {
            await executeRelease(res, reason);
            setViewTarget(null);
          }}
        />

        {/* Table Row Release AlertDialog */}
        <AlertDialog
          open={Boolean(releaseTarget)}
          onOpenChange={(open) => {
            if (!open && !isReleasingFromTable) {
              setReleaseTarget(null);
              setTableReleaseReason("");
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="w-4 h-4" />
                Release Reserved Stock?
              </AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to release all remaining reserved stock
                for reservation{" "}
                <span className="font-mono font-semibold text-foreground">
                  #{releaseTarget?.reservationNumber}
                </span>
                ? This action returns reserved units back to available stock and
                cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>

            <div className="space-y-1.5 py-1">
              <Label
                htmlFor="table-release-reason"
                className="text-xs font-medium"
              >
                Release Reason (Optional)
              </Label>
              <Textarea
                id="table-release-reason"
                rows={2}
                placeholder="e.g. Order cancelled or hold no longer required"
                value={tableReleaseReason}
                onChange={(e) => setTableReleaseReason(e.target.value)}
                disabled={isReleasingFromTable}
              />
            </div>

            <AlertDialogFooter>
              <AlertDialogCancel disabled={isReleasingFromTable}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  void handleConfirmTableRelease();
                }}
                disabled={isReleasingFromTable}
                className="bg-rose-600 text-white hover:bg-rose-500"
              >
                {isReleasingFromTable && (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                )}
                Confirm Release
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Create Modal */}
        <CreateReservationModal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          onSuccess={() => refreshReservations()}
          warehouses={warehouses}
        />

        {/* Fulfill Modal */}
        <FulfillReservationModal
          reservation={fulfillTarget}
          isOpen={Boolean(fulfillTarget)}
          onClose={() => setFulfillTarget(null)}
          onSuccess={() => refreshReservations()}
        />
      </div>
    </StockBalanceLayout>
  );
}
