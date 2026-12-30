/**
 * Stock Reservation Detail Modal Dialog Component
 * Displays full reservation header metadata, linked reference summary,
 * allocation progress breakdown, itemized line allocations (desktop Table + mobile Cards),
 * and shadcn AlertDialog confirmations for Fulfill and Release actions.
 */

import React, { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { formatLocaleDate, formatLocaleDateTime, formatLocaleNumber } from "@/lib/i18n/format";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Package,
  Send,
  Undo2,
  User,
  Warehouse,
} from "lucide-react";
import { getStockReservationByIdServerFn } from "../../api/stock-reservations.server";
import type {
  ReservationDTO,
  ReservationLineDTO,
} from "../../types/stock-balance.types";
import {
  ReservationStatusBadge,
  type ReservationRowData,
} from "./StockReservationTable";

interface ReservationDetailModalProps {
  reservation: ReservationRowData | null;
  isOpen: boolean;
  onClose: () => void;
  onFulfill?: (reservation: ReservationRowData) => void;
  onRelease?: (
    reservation: ReservationRowData,
    reason?: string,
  ) => Promise<void> | void;
}

function formatQty(value: string | number | undefined, language?: string): string {
  const parsed = typeof value === "number" ? value : parseFloat(value ?? "0");
  if (!Number.isFinite(parsed)) return formatLocaleNumber(0, language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return formatLocaleNumber(parsed, language, {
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

export function ReservationDetailModal({
  reservation,
  isOpen,
  onClose,
  onFulfill,
  onRelease,
}: ReservationDetailModalProps) {
  const { t, i18n } = useTranslation();
  const [confirmAction, setConfirmAction] = useState<
    "fulfill" | "release" | null
  >(null);
  const [releaseReason, setReleaseReason] = useState("");
  const [isProcessingAction, setIsProcessingAction] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);

  const renderSourceDocumentLink = (srcDetail: ReservationDTO | undefined) => {
    const ref = srcDetail?.referenceSummary;
    if (!ref) return null;

    if (ref.entityType === "SALES_ORDER") {
      return (
        <Button
          variant="outline"
          size="sm"
          asChild
          className="h-7 px-2.5 text-xs"
        >
          <Link to="/sales/orders/$orderId" params={{ orderId: ref.entityId }}>
            <ExternalLink className="w-3.5 h-3.5 me-1.5" />
            {t("stockBalance.reservations.detailModal.openOrder", "Open Order")}
          </Link>
        </Button>
      );
    }

    return (
      <Button variant="outline" size="sm" asChild className="h-7 px-2.5 text-xs">
        <Link
          to="/inventory/transfers/$transferId"
          params={{ transferId: ref.entityId }}
        >
          <ExternalLink className="w-3.5 h-3.5 me-1.5" />
          {t("stockBalance.reservations.detailModal.openTransfer", "Open Transfer")}
        </Link>
      </Button>
    );
  };

  useEffect(() => {
    if (!isOpen) {
      setConfirmAction(null);
      setReleaseReason("");
      setIsProcessingAction(false);
      setCopiedNumber(false);
    }
  }, [isOpen]);

  const {
    data: detail,
    isLoading,
    isError,
    error,
  } = useQuery<ReservationDTO>({
    queryKey: ["stock-reservation-detail", reservation?.id],
    queryFn: () =>
      getStockReservationByIdServerFn({
        data: { reservationId: reservation!.id },
      }),
    enabled: isOpen && Boolean(reservation?.id),
  });

  if (!reservation) return null;

  const reservationNumber =
    detail?.reservationNumber ?? reservation.reservationNumber;
  const activeStatus = detail?.status ?? reservation.status;
  const activeExpiresAt = detail?.expiresAt ?? reservation.expiresAt;
  const activeCreatedAt = detail?.createdAt ?? reservation.createdAt;
  const activeNotes = detail?.notes ?? reservation.notes;
  const activeCreatedBy =
    detail?.createdByEmployeeName ?? reservation.createdByEmployeeName;

  const lines: Array<
    ReservationLineDTO | NonNullable<ReservationRowData["lines"]>[number]
  > = detail?.lines ?? reservation.lines ?? [];

  const totals = lines.reduce(
    (acc, line) => {
      acc.requested += parseFloat(line.quantityRequested) || 0;
      acc.reserved += parseFloat(line.quantityReserved) || 0;
      acc.fulfilled += parseFloat(line.quantityFulfilled) || 0;
      acc.released += parseFloat(line.quantityReleased) || 0;
      acc.remaining += computeLineRemaining(line);
      return acc;
    },
    { requested: 0, reserved: 0, fulfilled: 0, released: 0, remaining: 0 },
  );

  const remainingLinesCount = lines.filter(
    (l) => computeLineRemaining(l) > 0,
  ).length;
  const fulfilledPct =
    totals.reserved > 0
      ? Math.min(100, (totals.fulfilled / totals.reserved) * 100)
      : 0;
  const releasedPct =
    totals.reserved > 0
      ? Math.min(100 - fulfilledPct, (totals.released / totals.reserved) * 100)
      : 0;
  const remainingPct = Math.max(0, 100 - fulfilledPct - releasedPct);

  const activeReferenceType = detail?.referenceType ?? reservation.referenceType;
  const isWorkflowManaged =
    activeReferenceType === "SALES_ORDER" || activeReferenceType === "FULFILLMENT";
  const canModify =
    activeStatus === "ACTIVE" || activeStatus === "PARTIALLY_FULFILLED";
  const canDirectFulfill = canModify && !isWorkflowManaged;
  const isOverdue =
    canModify && new Date(activeExpiresAt).getTime() < Date.now();

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(reservationNumber);
      setCopiedNumber(true);
      toast.success(
        t("stockBalance.reservations.detailModal.copiedToast", {
          number: reservationNumber,
        }),
      );
      setTimeout(() => setCopiedNumber(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleConfirmFulfill = () => {
    setConfirmAction(null);
    onFulfill?.(reservation);
  };

  const handleConfirmRelease = async () => {
    if (!onRelease) return;
    setIsProcessingAction(true);
    try {
      await onRelease(reservation, releaseReason.trim() || undefined);
      setConfirmAction(null);
      setReleaseReason("");
    } catch (err: any) {
      toast.error(
        err?.message ||
          t("stockBalance.reservations.detailModal.releaseError", "Failed to release stock reservation."),
      );
    } finally {
      setIsProcessingAction(false);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 gap-0 overflow-hidden">
          {/* Sticky Header */}
          <DialogHeader className="px-4 sm:px-6 pt-5 pb-4 border-b border-border shrink-0">
            <div className="flex flex-wrap items-center gap-2 pe-8">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary shrink-0">
                <Bookmark className="w-4 h-4" />
              </div>
              <DialogTitle className="font-mono text-base tracking-tight">
                {reservationNumber}
              </DialogTitle>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={handleCopyNumber}
                title={t("stockBalance.reservations.detailModal.copyTitle", "Copy reservation number")}
              >
                {copiedNumber ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </Button>
              <ReservationStatusBadge status={activeStatus} />
              {isOverdue && (
                <Badge
                  variant="destructive"
                  className="text-[10px] font-semibold"
                >
                  {t("stockBalance.reservations.detailModal.overdueBadge", "OVERDUE")}
                </Badge>
              )}
            </div>
            <DialogDescription className="mt-1">
              {t(
                "stockBalance.reservations.detailModal.description",
                "Reservation header, allocation breakdown, and itemized stock lines.",
              )}
            </DialogDescription>
          </DialogHeader>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
            {isError && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  {(error as Error)?.message ||
                    t(
                      "stockBalance.reservations.detailModal.loadErrorFallback",
                      "Could not load full reservation details. Showing summary fields.",
                    )}
                </AlertDescription>
              </Alert>
            )}

            {/* Metadata & Linked Reference Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
              <Card className="bg-muted/20">
                <CardContent className="p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground font-semibold uppercase tracking-wide text-[11px]">
                      {t("stockBalance.reservations.detailModal.sourceReference", "Source Reference")}
                    </span>
                    {renderSourceDocumentLink(detail)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-semibold">
                      {t(
                        `stockBalance.referenceTypes.${detail?.referenceType ?? reservation.referenceType}`,
                        detail?.referenceType ?? reservation.referenceType,
                      )}
                    </Badge>
                    {(detail?.referenceId ?? reservation.referenceId) ? (
                      <span className="font-mono font-semibold text-foreground">
                        {detail?.referenceId ?? reservation.referenceId}
                      </span>
                    ) : (
                      <span className="text-muted-foreground italic">
                        {t("stockBalance.reservations.detailModal.noExternalRef", "No external ref #")}
                      </span>
                    )}
                    {detail?.referenceSummary?.status && (
                      <Badge variant="secondary" className="text-[10px]">
                        {detail.referenceSummary.status}
                      </Badge>
                    )}
                  </div>
                  {detail?.referenceSummary?.subtitle && (
                    <p className="text-muted-foreground text-[11px]">
                      {detail.referenceSummary.subtitle}
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card className="bg-muted/20">
                <CardContent className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                      <Calendar className="w-3 h-3" />{" "}
                      {t("stockBalance.reservations.detailModal.createdAt", "Created At")}
                    </span>
                    <p className="font-medium text-foreground">
                      {formatLocaleDateTime(activeCreatedAt, i18n.language)}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                      <Clock className="w-3 h-3" />{" "}
                      {t("stockBalance.reservations.detailModal.expiresAt", "Expires At")}
                    </span>
                    <p
                      className={`font-medium ${
                        isOverdue
                          ? "text-destructive font-semibold"
                          : "text-foreground"
                      }`}
                    >
                      {formatLocaleDateTime(activeExpiresAt, i18n.language)}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                      <User className="w-3 h-3" />{" "}
                      {t("stockBalance.reservations.detailModal.createdBy", "Created By")}
                    </span>
                    <p className="font-medium text-foreground">
                      {activeCreatedBy ||
                        t("stockBalance.reservations.detailModal.systemUser", "System")}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground uppercase font-semibold">
                      {detail?.cancelledByEmployeeName
                        ? t("stockBalance.reservations.detailModal.cancelledBy", "Cancelled By")
                        : t("stockBalance.reservations.detailModal.lastUpdated", "Last Updated")}
                    </span>
                    <p className="font-medium text-foreground">
                      {detail?.cancelledByEmployeeName
                        ? detail.cancelledByEmployeeName
                        : detail?.updatedAt
                          ? formatLocaleDateTime(detail.updatedAt, i18n.language)
                          : "—"}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Notes */}
            {activeNotes && (
              <Card className="bg-muted/15">
                <CardContent className="p-3.5 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 text-muted-foreground font-semibold uppercase tracking-wide text-[11px]">
                    <FileText className="w-3.5 h-3.5" />
                    {t("stockBalance.reservations.detailModal.notes", "Notes")}
                  </div>
                  <p className="text-foreground whitespace-pre-wrap leading-relaxed">
                    {activeNotes}
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Allocation Breakdown KPI Strip + Visual Progress */}
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                <Card className="bg-muted/25">
                  <CardContent className="p-3">
                    <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                      {t("stockBalance.reservations.detailModal.linesCount", "Lines")}
                    </span>
                    <p className="text-base font-bold font-mono-numbers text-foreground mt-0.5">
                      {formatLocaleNumber(lines.length, i18n.language)}
                    </p>
                  </CardContent>
                </Card>
                <Card className="bg-muted/25">
                  <CardContent className="p-3">
                    <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                      {t("stockBalance.reservations.detailModal.requested", "Requested")}
                    </span>
                    <p className="text-base font-bold font-mono-numbers text-foreground mt-0.5">
                      {formatQty(totals.requested, i18n.language)}
                    </p>
                  </CardContent>
                </Card>
                <Card className="bg-muted/25">
                  <CardContent className="p-3">
                    <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                      {t("stockBalance.reservations.detailModal.reserved", "Reserved")}
                    </span>
                    <p className="text-base font-bold font-mono-numbers text-sky-600 dark:text-sky-400 mt-0.5">
                      {formatQty(totals.reserved, i18n.language)}
                    </p>
                  </CardContent>
                </Card>
                <Card className="bg-muted/25">
                  <CardContent className="p-3">
                    <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                      {t("stockBalance.reservations.detailModal.fulfilledReleased", "Fulfilled / Released")}
                    </span>
                    <p className="text-base font-bold font-mono-numbers text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {formatQty(totals.fulfilled, i18n.language)} /{" "}
                      {formatQty(totals.released, i18n.language)}
                    </p>
                  </CardContent>
                </Card>
                <Card className="col-span-2 sm:col-span-1 bg-muted/25 border-primary/30">
                  <CardContent className="p-3">
                    <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                      {t("stockBalance.reservations.detailModal.remaining", "Remaining")}
                    </span>
                    <p className="text-base font-bold font-mono-numbers text-foreground mt-0.5">
                      {formatQty(totals.remaining, i18n.language)}
                    </p>
                  </CardContent>
                </Card>
              </div>

              {totals.reserved > 0 && (
                <div className="space-y-1.5 rounded-lg border border-border bg-muted/15 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="font-semibold uppercase tracking-wide">
                      {t("stockBalance.reservations.detailModal.allocationProgress", "Allocation Progress")}
                    </span>
                    <div className="flex flex-wrap items-center gap-3 font-mono">
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {t("stockBalance.reservations.detailModal.fulfilledPct", {
                          pct: formatLocaleNumber(Math.round(fulfilledPct), i18n.language),
                        })}
                      </span>
                      <span>
                        {t("stockBalance.reservations.detailModal.releasedPct", {
                          pct: formatLocaleNumber(Math.round(releasedPct), i18n.language),
                        })}
                      </span>
                      <span className="text-amber-600 dark:text-amber-400">
                        {t("stockBalance.reservations.detailModal.remainingPct", {
                          pct: formatLocaleNumber(Math.round(remainingPct), i18n.language),
                        })}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden flex">
                    {fulfilledPct > 0 && (
                      <div
                        className="bg-emerald-500 h-full transition-all"
                        style={{ width: `${fulfilledPct}%` }}
                      />
                    )}
                    {releasedPct > 0 && (
                      <div
                        className="bg-slate-400 dark:bg-slate-600 h-full transition-all"
                        style={{ width: `${releasedPct}%` }}
                      />
                    )}
                    {remainingPct > 0 && (
                      <div
                        className="bg-amber-400 h-full transition-all"
                        style={{ width: `${remainingPct}%` }}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Itemized Stock Lines */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5" />
                  {t("stockBalance.reservations.detailModal.itemsTitle", {
                    count: formatLocaleNumber(lines.length, i18n.language),
                  })}
                </h4>
                {isLoading && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                    {t("stockBalance.reservations.detailModal.loadingDetails", "Loading full item details...")}
                  </span>
                )}
              </div>

              {isLoading && lines.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground border rounded-lg">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    {t("stockBalance.reservations.detailModal.loadingLines", "Loading reservation lines...")}
                  </div>
                </div>
              ) : lines.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground border rounded-lg">
                  {t(
                    "stockBalance.reservations.detailModal.noLines",
                    "No stock reservation lines are attached to this reservation header.",
                  )}
                </div>
              ) : (
                <>
                  {/* Mobile Line Cards */}
                  <div className="space-y-2.5 md:hidden">
                    {lines.map((line) => {
                      const enriched = line as ReservationLineDTO;
                      const remaining = computeLineRemaining(line);
                      return (
                        <Card key={line.id}>
                          <CardContent className="p-3.5 space-y-2.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-0.5 min-w-0">
                                <div className="font-semibold text-foreground truncate">
                                  {enriched.itemName || line.inventoryCode}
                                </div>
                                <div className="text-[11px] text-muted-foreground font-mono flex flex-wrap items-center gap-1.5">
                                  <span>{line.inventoryCode}</span>
                                  {enriched.sku && (
                                    <span>• {enriched.sku}</span>
                                  )}
                                  {enriched.uomCode && (
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] px-1 py-0"
                                    >
                                      {enriched.uomCode}
                                    </Badge>
                                  )}
                                </div>
                              </div>
                              <Badge
                                variant={remaining > 0 ? "warning" : "success"}
                                className="font-mono text-[10px] shrink-0"
                              >
                                {t("stockBalance.reservations.detailModal.remShort", {
                                  qty: formatQty(remaining, i18n.language),
                                })}
                              </Badge>
                            </div>

                            <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-2 pt-1 border-t border-border/50">
                              <span className="inline-flex items-center gap-1 text-foreground font-medium">
                                <Warehouse className="w-3 h-3 text-muted-foreground" />
                                {line.warehouseName}
                              </span>
                              {enriched.locationCode && (
                                <span className="font-mono">
                                  {t("stockBalance.reservations.detailModal.binPrefix", {
                                    bin: enriched.locationCode,
                                  })}
                                </span>
                              )}
                              {enriched.batchNumber && (
                                <span className="font-mono">
                                  {t("stockBalance.reservations.detailModal.batchPrefix", {
                                    batch: enriched.batchNumber,
                                  })}
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-4 gap-2 pt-1 text-center font-mono text-[11px]">
                              <div className="rounded bg-muted/40 p-1.5">
                                <span className="block text-[9px] text-muted-foreground">
                                  {t("stockBalance.reservations.detailModal.reqAbbr", "REQ")}
                                </span>
                                <span>{formatQty(line.quantityRequested, i18n.language)}</span>
                              </div>
                              <div className="rounded bg-muted/40 p-1.5">
                                <span className="block text-[9px] text-muted-foreground">
                                  {t("stockBalance.reservations.detailModal.resAbbr", "RES")}
                                </span>
                                <span>{formatQty(line.quantityReserved, i18n.language)}</span>
                              </div>
                              <div className="rounded bg-muted/40 p-1.5">
                                <span className="block text-[9px] text-muted-foreground">
                                  {t("stockBalance.reservations.detailModal.fulAbbr", "FUL")}
                                </span>
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  {formatQty(line.quantityFulfilled, i18n.language)}
                                </span>
                              </div>
                              <div className="rounded bg-muted/40 p-1.5">
                                <span className="block text-[9px] text-muted-foreground">
                                  {t("stockBalance.reservations.detailModal.relAbbr", "REL")}
                                </span>
                                <span>{formatQty(line.quantityReleased, i18n.language)}</span>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("stockBalance.reservations.detailModal.itemCol", "Item")}</TableHead>
                          <TableHead>{t("stockBalance.reservations.detailModal.warehouseBinBatchCol", "Warehouse / Bin / Batch")}</TableHead>
                          <TableHead className="text-end">
                            {t("stockBalance.reservations.detailModal.requestedCol", "Requested")}
                          </TableHead>
                          <TableHead className="text-end">
                            {t("stockBalance.reservations.detailModal.reservedCol", "Reserved")}
                          </TableHead>
                          <TableHead className="text-end">
                            {t("stockBalance.reservations.detailModal.fulfilledCol", "Fulfilled")}
                          </TableHead>
                          <TableHead className="text-end">
                            {t("stockBalance.reservations.detailModal.releasedCol", "Released")}
                          </TableHead>
                          <TableHead className="text-end">
                            {t("stockBalance.reservations.detailModal.remainingCol", "Remaining")}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lines.map((line) => {
                          const enriched = line as ReservationLineDTO;
                          const remaining = computeLineRemaining(line);
                          return (
                            <TableRow key={line.id} className="text-xs">
                              <TableCell>
                                <div className="space-y-0.5">
                                  <div className="font-medium text-foreground">
                                    {enriched.itemName || line.inventoryCode}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground font-mono flex flex-wrap items-center gap-1.5">
                                    <span>{line.inventoryCode}</span>
                                    {enriched.sku && (
                                      <span>
                                        • {t("stockBalance.comboboxes.skuLabel", { sku: enriched.sku })}
                                      </span>
                                    )}
                                    {enriched.uomCode && (
                                      <Badge
                                        variant="outline"
                                        className="text-[10px] px-1 py-0"
                                      >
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
                                        {t("stockBalance.reservations.detailModal.binPrefix", {
                                          bin: enriched.locationCode,
                                        })}
                                      </span>
                                    )}
                                    {enriched.batchNumber && (
                                      <span>
                                        {t("stockBalance.reservations.detailModal.batchPrefix", {
                                          batch: enriched.batchNumber,
                                        })}
                                        {enriched.batchExpiryDate &&
                                          ` ${t("stockBalance.reservations.detailModal.expShort", {
                                            date: formatLocaleDate(enriched.batchExpiryDate, i18n.language),
                                          })}`}
                                      </span>
                                    )}
                                    {!enriched.locationCode &&
                                      !enriched.batchNumber && (
                                        <span>
                                          {t(
                                            "stockBalance.reservations.detailModal.warehouseLevelAlloc",
                                            "Warehouse-level allocation",
                                          )}
                                        </span>
                                      )}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="text-end font-mono">
                                {formatQty(line.quantityRequested, i18n.language)}
                              </TableCell>
                              <TableCell className="text-end font-mono font-medium">
                                {formatQty(line.quantityReserved, i18n.language)}
                              </TableCell>
                              <TableCell className="text-end font-mono text-emerald-600 dark:text-emerald-400">
                                {formatQty(line.quantityFulfilled, i18n.language)}
                              </TableCell>
                              <TableCell className="text-end font-mono text-muted-foreground">
                                {formatQty(line.quantityReleased, i18n.language)}
                              </TableCell>
                              <TableCell className="text-end font-mono font-semibold text-foreground">
                                {formatQty(remaining, i18n.language)}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Sticky Footer */}
          <DialogFooter className="px-4 sm:px-6 py-3.5 border-t border-border bg-muted/20 flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              {canDirectFulfill && onFulfill && (
                <Button
                  type="button"
                  size="sm"
                  className="bg-emerald-600 text-white hover:bg-emerald-500"
                  onClick={() => setConfirmAction("fulfill")}
                >
                  <Send className="w-3.5 h-3.5 me-1.5" />
                  {t("stockBalance.reservations.detailModal.fulfillAction", "Fulfill Reservation")}
                </Button>
              )}
              {canModify && isWorkflowManaged && (
                <span className="text-xs text-muted-foreground">
                  {t(
                    "stockBalance.reservations.detailModal.workflowManagedHint",
                    "Managed by Warehouse Fulfillment — dispatch via Fulfillment / Sales Order workflow.",
                  )}
                </span>
              )}
              {canModify && onRelease && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setConfirmAction("release")}
                >
                  <Undo2 className="w-3.5 h-3.5 me-1.5" />
                  {t("stockBalance.reservations.detailModal.releaseAction", "Release Stock")}
                </Button>
              )}
            </div>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              {t("stockBalance.reservations.detailModal.close", "Close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Fulfill Confirmation AlertDialog */}
      <AlertDialog
        open={confirmAction === "fulfill"}
        onOpenChange={(open) => !open && setConfirmAction(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-500" />
              {t("stockBalance.reservations.detailModal.fulfillConfirmTitle", "Confirm Stock Fulfillment")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("stockBalance.reservations.detailModal.fulfillConfirmDesc1", "Proceed to fulfill reservation")}{" "}
              <span className="font-mono font-semibold text-foreground">
                #{reservationNumber}
              </span>
              {t("stockBalance.reservations.detailModal.fulfillConfirmDesc2", "? There are")}{" "}
              <strong className="text-foreground">
                {t("stockBalance.reservations.detailModal.fulfillConfirmUnits", {
                  qty: formatQty(totals.remaining, i18n.language),
                })}
              </strong>{" "}
              {t("stockBalance.reservations.detailModal.fulfillConfirmAcross", "across")}{" "}
              <strong className="text-foreground">
                {t("stockBalance.reservations.detailModal.fulfillConfirmLines", {
                  count: formatLocaleNumber(remainingLinesCount, i18n.language),
                })}
              </strong>
              {t(
                "stockBalance.reservations.detailModal.fulfillConfirmTail",
                ". Continuing opens the dispatch quantity review dialog before deducting physical on-hand stock.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t("stockBalance.reservations.detailModal.cancel", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmFulfill}
              className="bg-emerald-600 text-white hover:bg-emerald-500"
            >
              {t("stockBalance.reservations.detailModal.fulfillConfirmContinue", "Continue to Fulfill")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Release Confirmation AlertDialog */}
      <AlertDialog
        open={confirmAction === "release"}
        onOpenChange={(open) => {
          if (!open && !isProcessingAction) {
            setConfirmAction(null);
            setReleaseReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-4 h-4" />
              {t("stockBalance.reservations.detailModal.releaseConfirmTitle", "Release Reserved Stock?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("stockBalance.reservations.detailModal.releaseConfirmDesc1", "This will release")}{" "}
              <strong className="text-foreground">
                {t("stockBalance.reservations.detailModal.releaseConfirmUnits", {
                  qty: formatQty(totals.remaining, i18n.language),
                })}
              </strong>{" "}
              {t("stockBalance.reservations.detailModal.releaseConfirmOn", "on")}{" "}
              <span className="font-mono font-semibold text-foreground">
                #{reservationNumber}
              </span>{" "}
              {t(
                "stockBalance.reservations.detailModal.releaseConfirmTail",
                "back to available warehouse inventory. This action cannot be undone.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5 py-1">
            <Label
              htmlFor="detail-release-reason"
              className="text-xs font-medium"
            >
              {t("stockBalance.reservations.detailModal.releaseReasonLabel", "Release Reason (Optional)")}
            </Label>
            <Textarea
              id="detail-release-reason"
              rows={2}
              placeholder={t(
                "stockBalance.reservations.detailModal.releaseReasonPlaceholder",
                "e.g. Customer cancelled order or hold expired",
              )}
              value={releaseReason}
              onChange={(e) => setReleaseReason(e.target.value)}
              disabled={isProcessingAction}
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isProcessingAction}>
              {t("stockBalance.reservations.detailModal.keepReservation", "Keep Reservation")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmRelease();
              }}
              disabled={isProcessingAction}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              {isProcessingAction && (
                <Loader2 className="w-3.5 h-3.5 me-1.5 animate-spin" />
              )}
              {t("stockBalance.reservations.detailModal.confirmRelease", "Confirm Release")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
