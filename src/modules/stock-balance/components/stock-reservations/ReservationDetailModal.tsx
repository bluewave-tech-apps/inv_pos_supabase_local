/**
 * Stock Reservation Detail Modal Dialog Component
 * Displays full reservation header metadata, linked reference summary,
 * itemized line allocations (item, SKU, UOM, warehouse, location, batch, quantities),
 * and quick actions for active reservations.
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AlertCircle,
  Bookmark,
  Clock,
  ExternalLink,
  FileText,
  Package,
  Send,
  Undo2,
  Warehouse,
} from 'lucide-react';
import { getStockReservationByIdServerFn } from '../../api/stock-reservations.server';
import type { ReservationDTO, ReservationLineDTO } from '../../types/stock-balance.types';
import { ReservationStatusBadge, type ReservationRowData } from './StockReservationTable';

interface ReservationDetailModalProps {
  reservation: ReservationRowData | null;
  isOpen: boolean;
  onClose: () => void;
  onFulfill?: (reservation: ReservationRowData) => void;
  onRelease?: (reservation: ReservationRowData) => Promise<void> | void;
}

function formatQty(value: string | number | undefined): string {
  const parsed = typeof value === 'number' ? value : parseFloat(value ?? '0');
  if (!Number.isFinite(parsed)) return '0.00';
  return parsed.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

function computeLineRemaining(line: {
  quantityReserved: string;
  quantityFulfilled: string;
  quantityReleased: string;
  quantityRemaining?: string;
}): number {
  if (line.quantityRemaining !== undefined) {
    return parseFloat(line.quantityRemaining) || 0;
  }
  const reserved = parseFloat(line.quantityReserved) || 0;
  const fulfilled = parseFloat(line.quantityFulfilled) || 0;
  const released = parseFloat(line.quantityReleased) || 0;
  return Math.max(0, reserved - fulfilled - released);
}

function renderSourceDocumentLink(detail: ReservationDTO | undefined) {
  const ref = detail?.referenceSummary;
  if (!ref) return null;

  if (ref.entityType === 'SALES_ORDER') {
    return (
      <Button variant="outline" size="sm" asChild className="h-7 px-2.5 text-xs">
        <Link to="/sales/orders/$orderId" params={{ orderId: ref.entityId }}>
          <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
          Open Order
        </Link>
      </Button>
    );
  }

  return (
    <Button variant="outline" size="sm" asChild className="h-7 px-2.5 text-xs">
      <Link to="/inventory/transfers/$transferId" params={{ transferId: ref.entityId }}>
        <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
        Open Transfer
      </Link>
    </Button>
  );
}

export function ReservationDetailModal({
  reservation,
  isOpen,
  onClose,
  onFulfill,
  onRelease,
}: ReservationDetailModalProps) {
  const {
    data: detail,
    isLoading,
    isError,
    error,
  } = useQuery<ReservationDTO>({
    queryKey: ['stock-reservation-detail', reservation?.id],
    queryFn: () =>
      getStockReservationByIdServerFn({
        data: { reservationId: reservation!.id },
      }),
    enabled: isOpen && Boolean(reservation?.id),
  });

  if (!reservation) return null;

  const activeStatus = detail?.status ?? reservation.status;
  const activeExpiresAt = detail?.expiresAt ?? reservation.expiresAt;
  const activeCreatedAt = detail?.createdAt ?? reservation.createdAt;
  const activeNotes = detail?.notes ?? reservation.notes;
  const activeCreatedBy = detail?.createdByEmployeeName ?? reservation.createdByEmployeeName;

  const lines: Array<ReservationLineDTO | NonNullable<ReservationRowData['lines']>[number]> =
    detail?.lines ?? reservation.lines ?? [];

  const totals = lines.reduce(
    (acc, line) => {
      acc.requested += parseFloat(line.quantityRequested) || 0;
      acc.reserved += parseFloat(line.quantityReserved) || 0;
      acc.fulfilled += parseFloat(line.quantityFulfilled) || 0;
      acc.released += parseFloat(line.quantityReleased) || 0;
      acc.remaining += computeLineRemaining(line);
      return acc;
    },
    { requested: 0, reserved: 0, fulfilled: 0, released: 0, remaining: 0 }
  );

  const canModify = activeStatus === 'ACTIVE' || activeStatus === 'PARTIALLY_FULFILLED';
  const isOverdue = canModify && new Date(activeExpiresAt).getTime() < Date.now();

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div className="flex items-center gap-2.5">
              <Bookmark className="w-5 h-5 text-primary" />
              <DialogTitle className="font-mono text-base">
                {detail?.reservationNumber ?? reservation.reservationNumber}
              </DialogTitle>
              <ReservationStatusBadge status={activeStatus} />
              {isOverdue && (
                <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                  OVERDUE
                </Badge>
              )}
            </div>
          </div>
          <DialogDescription>
            Reservation header, allocation breakdown, and itemized stock lines.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {isError && (
            <div className="flex items-center gap-2 p-3 text-xs text-rose-800 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900 rounded-md">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>
                {(error as Error)?.message ||
                  'Could not load full reservation details. Showing summary fields.'}
              </span>
            </div>
          )}

          {/* Metadata & Linked Reference Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg border bg-muted/30 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground font-medium uppercase tracking-wide text-[11px]">
                  Source Reference
                </span>
                {renderSourceDocumentLink(detail)}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-semibold">
                  {detail?.referenceType ?? reservation.referenceType}
                </Badge>
                {(detail?.referenceId ?? reservation.referenceId) && (
                  <span className="font-mono font-semibold text-foreground">
                    {detail?.referenceId ?? reservation.referenceId}
                  </span>
                )}
                {detail?.referenceSummary?.status && (
                  <Badge variant="secondary" className="text-[10px]">
                    {detail.referenceSummary.status}
                  </Badge>
                )}
              </div>
              {detail?.referenceSummary?.subtitle && (
                <p className="text-muted-foreground">{detail.referenceSummary.subtitle}</p>
              )}
            </div>

            <div className="p-3 rounded-lg border bg-muted/30 grid grid-cols-2 gap-x-4 gap-y-2">
              <div>
                <span className="text-[11px] text-muted-foreground uppercase font-medium">
                  Created At
                </span>
                <p className="font-medium text-foreground">
                  {new Date(activeCreatedAt).toLocaleString()}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground uppercase font-medium">
                  Expires At
                </span>
                <p
                  className={`font-medium ${
                    isOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'
                  }`}
                >
                  {new Date(activeExpiresAt).toLocaleString()}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground uppercase font-medium">
                  Created By
                </span>
                <p className="font-medium text-foreground">{activeCreatedBy || 'System'}</p>
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground uppercase font-medium">
                  {detail?.cancelledByEmployeeName ? 'Cancelled By' : 'Last Updated'}
                </span>
                <p className="font-medium text-foreground">
                  {detail?.cancelledByEmployeeName
                    ? detail.cancelledByEmployeeName
                    : detail?.updatedAt
                      ? new Date(detail.updatedAt).toLocaleString()
                      : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Notes */}
          {activeNotes && (
            <div className="p-3 rounded-lg border bg-muted/20 text-xs space-y-1">
              <div className="flex items-center gap-1.5 text-muted-foreground font-medium uppercase tracking-wide text-[11px]">
                <FileText className="w-3.5 h-3.5" />
                Notes
              </div>
              <p className="text-foreground whitespace-pre-wrap">{activeNotes}</p>
            </div>
          )}

          {/* Summary Totals Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="p-2.5 rounded-lg border bg-muted/40">
              <span className="text-[10px] text-muted-foreground uppercase font-medium">Lines</span>
              <p className="text-base font-bold text-foreground">{lines.length}</p>
            </div>
            <div className="p-2.5 rounded-lg border bg-muted/40">
              <span className="text-[10px] text-muted-foreground uppercase font-medium">
                Requested
              </span>
              <p className="text-base font-bold text-foreground">{formatQty(totals.requested)}</p>
            </div>
            <div className="p-2.5 rounded-lg border bg-muted/40">
              <span className="text-[10px] text-muted-foreground uppercase font-medium">
                Reserved
              </span>
              <p className="text-base font-bold text-blue-700 dark:text-blue-400">
                {formatQty(totals.reserved)}
              </p>
            </div>
            <div className="p-2.5 rounded-lg border bg-muted/40">
              <span className="text-[10px] text-muted-foreground uppercase font-medium">
                Fulfilled / Released
              </span>
              <p className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                {formatQty(totals.fulfilled)} / {formatQty(totals.released)}
              </p>
            </div>
            <div className="p-2.5 rounded-lg border bg-muted/40">
              <span className="text-[10px] text-muted-foreground uppercase font-medium">
                Remaining
              </span>
              <p className="text-base font-bold text-foreground">{formatQty(totals.remaining)}</p>
            </div>
          </div>

          {/* Reserved Items Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5" />
                Reserved Items & Allocations
              </h4>
              {isLoading && (
                <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 animate-spin" />
                  Loading full item details...
                </span>
              )}
            </div>

            <div className="border rounded-md overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>Item</TableHead>
                    <TableHead>Warehouse / Bin / Batch</TableHead>
                    <TableHead className="text-right">Requested</TableHead>
                    <TableHead className="text-right">Reserved</TableHead>
                    <TableHead className="text-right">Fulfilled</TableHead>
                    <TableHead className="text-right">Released</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading && lines.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                        <div className="flex items-center justify-center gap-2">
                          <Clock className="w-4 h-4 animate-spin text-primary" />
                          Loading reservation lines...
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : lines.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                        No stock reservation lines are attached to this reservation header.
                      </TableCell>
                    </TableRow>
                  ) : (
                    lines.map((line) => {
                      const enriched = line as ReservationLineDTO;
                      const remaining = computeLineRemaining(line);
                      return (
                        <TableRow key={line.id} className="hover:bg-muted/30 text-xs">
                          <TableCell>
                            <div className="space-y-0.5">
                              <div className="font-medium text-foreground">
                                {enriched.itemName || line.inventoryCode}
                              </div>
                              <div className="text-[11px] text-muted-foreground font-mono flex flex-wrap items-center gap-1.5">
                                <span>{line.inventoryCode}</span>
                                {enriched.sku && <span>• SKU: {enriched.sku}</span>}
                                {enriched.uomCode && (
                                  <Badge variant="outline" className="text-[10px] px-1 py-0">
                                    {enriched.uomCode}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1 font-medium text-foreground">
                                <Warehouse className="w-3 h-3 text-muted-foreground" />
                                <span>{line.warehouseName}</span>
                                {enriched.warehouseCode && (
                                  <span className="font-mono text-[11px] text-muted-foreground">
                                    ({enriched.warehouseCode})
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-muted-foreground flex flex-wrap gap-2">
                                {enriched.locationCode && (
                                  <span>
                                    Bin: <span className="font-mono">{enriched.locationCode}</span>
                                  </span>
                                )}
                                {enriched.batchNumber && (
                                  <span>
                                    Batch: <span className="font-mono">{enriched.batchNumber}</span>
                                    {enriched.batchExpiryDate &&
                                      ` (Exp ${new Date(enriched.batchExpiryDate).toLocaleDateString()})`}
                                  </span>
                                )}
                                {!enriched.locationCode && !enriched.batchNumber && (
                                  <span>Warehouse-level allocation</span>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {formatQty(line.quantityRequested)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-medium">
                            {formatQty(line.quantityReserved)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-emerald-700 dark:text-emerald-400">
                            {formatQty(line.quantityFulfilled)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-muted-foreground">
                            {formatQty(line.quantityReleased)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-foreground">
                            {formatQty(remaining)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 sm:justify-between pt-2 border-t">
          <div className="flex items-center gap-2">
            {canModify && onFulfill && (
              <Button
                variant="outline"
                size="sm"
                className="text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                onClick={() => onFulfill(reservation)}
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />
                Fulfill
              </Button>
            )}
            {canModify && onRelease && (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-rose-600"
                onClick={() => onRelease(reservation)}
              >
                <Undo2 className="w-3.5 h-3.5 mr-1.5" />
                Release
              </Button>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
