/**
 * Inter-Warehouse Transfer Receipt & Inspection Modal
 * Feature: 007-stock-balance-engine (US6 / T046)
 *
 * Upgraded with:
 * - Searchable TransferDispatchCombobox for pending / partial dispatches
 * - Transfer Order Summary Card (origin -> destination route, progress, ref #, notes)
 * - shadcn Tabs ("Receive Items" & "Receipt History")
 * - Per-line Intact, Damaged (with Quarantine/Damaged Bin + required notes), and
 *   Shortage / Lost in Transit (with IN_TRANSIT write-off & audit log + required notes)
 * - Destination Bin picker via WarehouseLocationCombobox
 * - Strict remaining-in-transit over-receipt guards & "Receive All Intact" quick-fill
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  History,
  Info,
  Loader2,
  Lock,
  PackageCheck,
  PackageX,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import {
  getTransferDispatchDetailServerFn,
  postTransferReceiptServerFn,
} from '../../api/stock-transactions.server';
import type { TransferDispatchOrderDetailDTO } from '../../types/stock-balance.types';
import {
  TransferDispatchCombobox,
  WarehouseCombobox,
  WarehouseLocationCombobox,
} from '../common';

interface ReceiptLineFormState {
  key: string;
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  sku: string | null;
  uomCode: string | null;
  batchId: string | null;
  batchNumber: string | null;
  originLocationCode: string | null;
  dispatchedQty: number;
  prevIntactQty: number;
  prevDamagedQty: number;
  prevShortageQty: number;
  remainingInTransit: number;
  quantityReceivedIntact: string;
  quantityDamaged: string;
  quantityShortage: string;
  destinationLocationId: string;
  damagedLocationId: string;
  damageNotes: string;
  shortageNotes: string;
}

interface TransferReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialDispatchTx?: {
    id: string;
    transactionNumber: string;
    destinationWarehouseId?: string;
    destinationWarehouseName?: string;
  } | null;
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>;
}

function toNum(val: string | number | undefined | null): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (!val) return 0;
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : 0;
}

function formatQty(val: number | string): string {
  const n = toNum(val);
  return n.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

function formatRawDecimal(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  return Number(n.toFixed(4)).toString();
}

export function TransferReceiptModal({
  isOpen,
  onClose,
  onSuccess,
  initialDispatchTx,
  warehouses = [],
}: TransferReceiptModalProps) {
  const queryClient = useQueryClient();

  const [selectedDispatchId, setSelectedDispatchId] = useState<string>('');
  const [filterWarehouseId, setFilterWarehouseId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<string>('receive');
  const [notes, setNotes] = useState<string>('');
  const [lines, setLines] = useState<ReceiptLineFormState[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Sync modal state whenever opened or initialDispatchTx changes
  useEffect(() => {
    if (isOpen) {
      setSelectedDispatchId(initialDispatchTx?.id || initialDispatchTx?.transactionNumber || '');
      setFilterWarehouseId(initialDispatchTx?.destinationWarehouseId || '');
      setActiveTab('receive');
      setNotes('');
      setErrorMessage(null);
      setSuccessMessage(null);
      if (!initialDispatchTx?.id && !initialDispatchTx?.transactionNumber) {
        setLines([]);
      }
    } else {
      setSelectedDispatchId('');
      setFilterWarehouseId('');
      setLines([]);
      setNotes('');
      setErrorMessage(null);
      setSuccessMessage(null);
    }
  }, [isOpen, initialDispatchTx?.id, initialDispatchTx?.transactionNumber, initialDispatchTx?.destinationWarehouseId]);

  // Fetch authoritative dispatch order details & receipt history
  const {
    data: dispatchDetail,
    isLoading: isLoadingDetail,
    isError: isDetailError,
    error: detailError,
  } = useQuery<TransferDispatchOrderDetailDTO | null>({
    queryKey: ['transfer-dispatch-detail', selectedDispatchId],
    queryFn: () =>
      getTransferDispatchDetailServerFn({
        data: { dispatchTransactionId: selectedDispatchId },
      }),
    enabled: isOpen && Boolean(selectedDispatchId),
    staleTime: 10_000,
  });

  // Populate line items when dispatch detail loads or changes
  useEffect(() => {
    if (!dispatchDetail) {
      if (!selectedDispatchId) setLines([]);
      return;
    }

    setLines(
      dispatchDetail.lines.map((l) => {
        const remaining = toNum(l.quantityRemainingInTransit);
        return {
          key: `${l.inventoryItemId}::${l.batchId ?? 'NONE'}`,
          inventoryItemId: l.inventoryItemId,
          inventoryCode: l.inventoryCode,
          itemName: l.itemName,
          sku: l.sku,
          uomCode: l.uomCode,
          batchId: l.batchId,
          batchNumber: l.batchNumber,
          originLocationCode: l.originLocationCode,
          dispatchedQty: toNum(l.quantityDispatched),
          prevIntactQty: toNum(l.quantityReceivedIntact),
          prevDamagedQty: toNum(l.quantityReceivedDamaged),
          prevShortageQty: toNum(l.quantityShortage),
          remainingInTransit: remaining,
          quantityReceivedIntact: remaining > 0 ? formatRawDecimal(remaining) : '0',
          quantityDamaged: '0',
          quantityShortage: '0',
          destinationLocationId: '',
          damagedLocationId: '',
          damageNotes: '',
          shortageNotes: '',
        };
      })
    );
  }, [dispatchDetail, selectedDispatchId]);

  const effectiveDestinationWarehouseId =
    dispatchDetail?.destinationWarehouse.id || filterWarehouseId;

  const updateLine = (key: string, patch: Partial<ReceiptLineFormState>) => {
    setErrorMessage(null);
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const handleReceiveAllIntact = () => {
    setErrorMessage(null);
    setLines((prev) =>
      prev.map((l) => ({
        ...l,
        quantityReceivedIntact: l.remainingInTransit > 0 ? formatRawDecimal(l.remainingInTransit) : '0',
        quantityDamaged: '0',
        quantityShortage: '0',
        damageNotes: '',
        shortageNotes: '',
      }))
    );
  };

  const handleClearQuantities = () => {
    setErrorMessage(null);
    setLines((prev) =>
      prev.map((l) => ({
        ...l,
        quantityReceivedIntact: '0',
        quantityDamaged: '0',
        quantityShortage: '0',
        damageNotes: '',
        shortageNotes: '',
      }))
    );
  };

  // Per-line validation computation
  const lineValidations = useMemo(() => {
    const map = new Map<
      string,
      {
        intact: number;
        damaged: number;
        shortage: number;
        totalClear: number;
        afterRemaining: number;
        overReceipt: boolean;
        missingDamageNotes: boolean;
        missingShortageNotes: boolean;
        hasError: boolean;
      }
    >();

    for (const l of lines) {
      const intact = Math.max(0, toNum(l.quantityReceivedIntact));
      const damaged = Math.max(0, toNum(l.quantityDamaged));
      const shortage = Math.max(0, toNum(l.quantityShortage));
      const totalClear = intact + damaged + shortage;
      const overReceipt = totalClear - l.remainingInTransit > 0.0001;
      const missingDamageNotes = damaged > 0 && l.damageNotes.trim().length < 3;
      const missingShortageNotes = shortage > 0 && l.shortageNotes.trim().length < 3;
      const afterRemaining = Math.max(0, l.remainingInTransit - totalClear);

      map.set(l.key, {
        intact,
        damaged,
        shortage,
        totalClear,
        afterRemaining,
        overReceipt,
        missingDamageNotes,
        missingShortageNotes,
        hasError: overReceipt || missingDamageNotes || missingShortageNotes,
      });
    }
    return map;
  }, [lines]);

  const totals = useMemo(() => {
    let activeLines = 0;
    let intact = 0;
    let damaged = 0;
    let shortage = 0;
    let hasValidationError = false;

    for (const l of lines) {
      const v = lineValidations.get(l.key);
      if (!v) continue;
      if (v.totalClear > 0) activeLines += 1;
      intact += v.intact;
      damaged += v.damaged;
      shortage += v.shortage;
      if (v.hasError) hasValidationError = true;
    }

    return {
      activeLines,
      intact,
      damaged,
      shortage,
      totalCleared: intact + damaged + shortage,
      hasValidationError,
    };
  }, [lines, lineValidations]);

  const progressPercent = useMemo(() => {
    if (!dispatchDetail) return 0;
    const dispatched = toNum(dispatchDetail.totalDispatchedQty);
    const cleared = toNum(dispatchDetail.totalClearedQty);
    if (dispatched <= 0) return 0;
    return Math.min(100, Math.round((cleared / dispatched) * 100));
  }, [dispatchDetail]);

  const isSettled =
    dispatchDetail?.receiptStatus === 'FULLY_RECEIVED' ||
    dispatchDetail?.receiptStatus === 'RETURNED_TO_SOURCE';
  const isReturnedToSource = dispatchDetail?.receiptStatus === 'RETURNED_TO_SOURCE';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!dispatchDetail) {
      setErrorMessage('Please select a valid Transfer Dispatch order first.');
      return;
    }
    if (isSettled) {
      setErrorMessage(
        isReturnedToSource
          ? 'This dispatch order has already been recalled back to the source warehouse.'
          : 'This dispatch order has already been fully received.'
      );
      return;
    }
    if (!effectiveDestinationWarehouseId) {
      setErrorMessage('Destination warehouse is required.');
      return;
    }

    const linesToSubmit = lines.filter((l) => {
      const v = lineValidations.get(l.key);
      return v && v.totalClear > 0;
    });

    if (linesToSubmit.length === 0) {
      setErrorMessage(
        'Enter at least one Intact, Damaged, or Shortage quantity (> 0) to confirm receipt.'
      );
      return;
    }

    for (const l of linesToSubmit) {
      const v = lineValidations.get(l.key)!;
      if (v.overReceipt) {
        setErrorMessage(
          `Item ${l.inventoryCode}: total (${formatQty(v.totalClear)}) exceeds remaining in-transit (${formatQty(l.remainingInTransit)}).`
        );
        return;
      }
      if (v.missingDamageNotes) {
        setErrorMessage(
          `Item ${l.inventoryCode}: please enter damage notes (min 3 characters) when Damaged qty > 0.`
        );
        return;
      }
      if (v.missingShortageNotes) {
        setErrorMessage(
          `Item ${l.inventoryCode}: please enter shortage reason/notes (min 3 characters) when Shortage qty > 0.`
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const result = await postTransferReceiptServerFn({
        data: {
          dispatchTransactionId: dispatchDetail.id,
          destinationWarehouseId: effectiveDestinationWarehouseId,
          notes: notes.trim() || undefined,
          lines: linesToSubmit.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            batchId: l.batchId,
            quantityReceivedIntact: formatRawDecimal(toNum(l.quantityReceivedIntact)),
            quantityDamaged: formatRawDecimal(toNum(l.quantityDamaged)),
            quantityShortage: formatRawDecimal(toNum(l.quantityShortage)),
            destinationLocationId: l.destinationLocationId || undefined,
            damagedLocationId: l.damagedLocationId || undefined,
            damageNotes: l.damageNotes.trim() || undefined,
            shortageNotes: l.shortageNotes.trim() || undefined,
          })),
        },
      });

      const msg = `Transfer Receipt ${result.transactionNumber} confirmed and posted!`;
      setSuccessMessage(msg);
      toast.success(msg);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['stock-availability'] }),
        queryClient.invalidateQueries({ queryKey: ['pending-transfer-dispatches'] }),
        queryClient.invalidateQueries({ queryKey: ['transfer-dispatch-detail'] }),
      ]);

      onSuccess?.();
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to confirm transfer receipt');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <TooltipProvider delayDuration={200}>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-5xl max-h-[92vh] flex flex-col p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-4 sm:px-6 pt-5 pb-4 border-b border-border shrink-0">
            <div className="flex items-center gap-2.5 pr-6">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                <PackageCheck className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle>Confirm Inter-Warehouse Transfer Receipt</DialogTitle>
                <DialogDescription className="mt-0.5">
                  Select an in-transit dispatch order, inspect delivered quantities, isolate
                  damaged stock, and record any transit shortages.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
              {errorMessage && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}

              {successMessage && (
                <Alert variant="success">
                  <CheckCircle2 className="h-4 w-4" />
                  <AlertDescription>{successMessage}</AlertDescription>
                </Alert>
              )}

              {isDetailError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    {(detailError as Error)?.message || 'Failed to load dispatch order details.'}
                  </AlertDescription>
                </Alert>
              )}

              {/* Order & Warehouse Selector Bar */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 rounded-lg border border-border bg-muted/20 p-3.5">
                <div className="md:col-span-5 space-y-1.5">
                  <Label htmlFor="filter-dest-wh" className="text-xs font-medium flex items-center gap-1.5">
                    <span>Receiving Warehouse</span>
                    {dispatchDetail && (
                      <Badge variant="outline" className="h-4 px-1 text-[10px] gap-1 font-normal">
                        <Lock className="w-2.5 h-2.5" />
                        Locked to Dispatch
                      </Badge>
                    )}
                  </Label>
                  <WarehouseCombobox
                    id="filter-dest-wh"
                    value={effectiveDestinationWarehouseId}
                    onChange={(val) => {
                      setFilterWarehouseId(val);
                      setErrorMessage(null);
                    }}
                    warehouses={warehouses}
                    allowClear={!dispatchDetail}
                    clearLabel="All Receiving Warehouses"
                    placeholder="Filter by receiving warehouse..."
                    disabled={Boolean(dispatchDetail)}
                    triggerClassName="h-9 text-xs"
                  />
                </div>

                <div className="md:col-span-7 space-y-1.5">
                  <Label htmlFor="dispatch-order-select" className="text-xs font-medium">
                    Transfer Dispatch Order <span className="text-destructive">*</span>
                  </Label>
                  {initialDispatchTx?.id ? (
                    <div className="h-9 px-3 rounded-md border border-input bg-muted/40 flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                        {initialDispatchTx.transactionNumber}
                      </span>
                      {dispatchDetail && (
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {dispatchDetail.originWarehouse.warehouseCode} →{' '}
                          {dispatchDetail.destinationWarehouse.warehouseCode}
                        </Badge>
                      )}
                    </div>
                  ) : (
                    <TransferDispatchCombobox
                      id="dispatch-order-select"
                      value={selectedDispatchId}
                      destinationWarehouseId={filterWarehouseId || undefined}
                      onChange={(id, dto) => {
                        setSelectedDispatchId(id);
                        if (dto?.destinationWarehouse.id) {
                          setFilterWarehouseId(dto.destinationWarehouse.id);
                        }
                        setErrorMessage(null);
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Loading Skeleton */}
              {selectedDispatchId && isLoadingDetail && (
                <Card>
                  <CardContent className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    <span>Loading transfer dispatch details and receipt history...</span>
                  </CardContent>
                </Card>
              )}

              {/* Empty State Before Dispatch Selection */}
              {!selectedDispatchId && (
                <Card className="border-dashed">
                  <CardContent className="py-10 text-center space-y-2">
                    <ClipboardList className="w-8 h-8 mx-auto text-muted-foreground/60" />
                    <p className="text-sm font-medium">Select a Transfer Dispatch Order</p>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      Choose a pending or partially-received dispatch above to inspect dispatched
                      items, view prior transfer receipts, and confirm inbound quantities.
                    </p>
                  </CardContent>
                </Card>
              )}

              {/* Dispatch Order Summary Card & Tabs */}
              {dispatchDetail && !isLoadingDetail && (
                <>
                  <Card className="bg-card/60">
                    <CardContent className="p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="font-mono text-xs font-semibold">
                            {dispatchDetail.transactionNumber}
                          </Badge>
                          <div className="flex items-center gap-1.5 text-xs">
                            <Badge variant="secondary" className="font-mono text-[11px]">
                              {dispatchDetail.originWarehouse.warehouseCode} •{' '}
                              {dispatchDetail.originWarehouse.name}
                            </Badge>
                            <ArrowRight className="w-3.5 h-3.5 text-primary shrink-0" />
                            <Badge variant="info" className="font-mono text-[11px]">
                              {dispatchDetail.destinationWarehouse.warehouseCode} •{' '}
                              {dispatchDetail.destinationWarehouse.name}
                            </Badge>
                          </div>
                        </div>

                        <Badge
                          variant={
                            dispatchDetail.receiptStatus === 'FULLY_RECEIVED'
                              ? 'success'
                              : dispatchDetail.receiptStatus === 'PARTIALLY_RECEIVED'
                                ? 'warning'
                                : dispatchDetail.receiptStatus === 'RETURNED_TO_SOURCE'
                                  ? 'secondary'
                                  : 'info'
                          }
                          className="text-[11px] font-semibold"
                        >
                          {dispatchDetail.receiptStatus === 'FULLY_RECEIVED'
                            ? 'Fully Received'
                            : dispatchDetail.receiptStatus === 'PARTIALLY_RECEIVED'
                              ? 'Partially Received'
                              : dispatchDetail.receiptStatus === 'RETURNED_TO_SOURCE'
                                ? 'Returned to Source'
                                : 'Pending Receipt'}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="rounded-md border border-border/70 bg-muted/20 px-2.5 py-2">
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            Dispatched
                          </div>
                          <div className="font-mono font-semibold text-sm mt-0.5">
                            {formatQty(dispatchDetail.totalDispatchedQty)}
                          </div>
                        </div>
                        <div className="rounded-md border border-border/70 bg-muted/20 px-2.5 py-2">
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            Cleared So Far
                          </div>
                          <div className="font-mono font-semibold text-sm mt-0.5 text-emerald-600 dark:text-emerald-400">
                            {formatQty(dispatchDetail.totalClearedQty)}
                          </div>
                        </div>
                        <div className="rounded-md border border-border/70 bg-muted/20 px-2.5 py-2">
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            Remaining In Transit
                          </div>
                          <div className="font-mono font-semibold text-sm mt-0.5 text-amber-600 dark:text-amber-400">
                            {formatQty(dispatchDetail.totalRemainingInTransitQty)}
                          </div>
                        </div>
                        <div className="rounded-md border border-border/70 bg-muted/20 px-2.5 py-2">
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            Receipt Orders
                          </div>
                          <div className="font-mono font-semibold text-sm mt-0.5">
                            {dispatchDetail.receiptsCount}{' '}
                            <span className="text-[11px] font-normal text-muted-foreground">
                              posted
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Fulfillment Progress Bar + Metadata */}
                      <div className="space-y-1.5">
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 transition-all duration-300"
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span>
                            Dispatched:{' '}
                            <span className="text-foreground">
                              {new Date(dispatchDetail.transactionDate).toLocaleString()}
                            </span>
                            {dispatchDetail.referenceId && (
                              <>
                                {' '}
                                • Ref:{' '}
                                <span className="font-mono text-foreground">
                                  {dispatchDetail.referenceId}
                                </span>
                              </>
                            )}
                          </span>
                          <span className="font-mono">{progressPercent}% accounted</span>
                        </div>
                        {dispatchDetail.notes && (
                          <div className="text-[11px] text-muted-foreground italic border-t border-border/50 pt-1.5">
                            Dispatch Note: &ldquo;{dispatchDetail.notes}&rdquo;
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  {isSettled && (
                    <Alert variant={isReturnedToSource ? 'warning' : 'success'}>
                      <CheckCircle2 className="h-4 w-4" />
                      <AlertDescription>
                        {isReturnedToSource ? (
                          <>
                            Remaining transit stock on{' '}
                            <strong>{dispatchDetail.transactionNumber}</strong> was recalled back to
                            the source warehouse. Review the <strong>Receipt History</strong> tab for
                            full recall and prior receipt details.
                          </>
                        ) : (
                          <>
                            All dispatched units on{' '}
                            <strong>{dispatchDetail.transactionNumber}</strong> have already been
                            received or reconciled. Review the <strong>Receipt History</strong> tab
                            for prior Transfer Receipt details.
                          </>
                        )}
                      </AlertDescription>
                    </Alert>
                  )}

                  {/* Main Tabs: Receive Items vs Receipt History */}
                  <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <TabsList>
                        <TabsTrigger value="receive" className="gap-1.5 text-xs">
                          <PackageCheck className="w-3.5 h-3.5" />
                          Receive Items
                          <Badge variant="secondary" className="h-4 px-1 text-[10px] font-mono">
                            {lines.length}
                          </Badge>
                        </TabsTrigger>
                        <TabsTrigger value="history" className="gap-1.5 text-xs">
                          <History className="w-3.5 h-3.5" />
                          Receipt History
                          <Badge variant="secondary" className="h-4 px-1 text-[10px] font-mono">
                            {dispatchDetail.receiptsCount}
                          </Badge>
                        </TabsTrigger>
                      </TabsList>

                      {activeTab === 'receive' && !isSettled && (
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs gap-1.5"
                            onClick={handleReceiveAllIntact}
                          >
                            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                            Receive All Intact
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs gap-1.5 text-muted-foreground"
                            onClick={handleClearQuantities}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Clear Qtys
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* TAB 1: RECEIVE ITEMS */}
                    <TabsContent value="receive" className="space-y-4 mt-3">
                      <div className="space-y-2.5">
                        {lines.map((line, idx) => {
                          const v = lineValidations.get(line.key);
                          const isLineClosed = line.remainingInTransit <= 0;
                          const damagedQty = v?.damaged ?? 0;
                          const shortageQty = v?.shortage ?? 0;

                          return (
                            <Card
                              key={line.key}
                              className={cn(
                                'transition-colors',
                                v?.hasError
                                  ? 'border-destructive/70 bg-destructive/5'
                                  : isLineClosed
                                    ? 'opacity-70 bg-muted/20'
                                    : 'border-border'
                              )}
                            >
                              <CardContent className="p-3.5 space-y-3">
                                {/* Item Header + Balance Badges */}
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="space-y-0.5 min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <Badge variant="outline" className="font-mono text-[10px]">
                                        #{idx + 1}
                                      </Badge>
                                      <span className="text-xs font-semibold truncate">
                                        {line.itemName}
                                      </span>
                                      <Badge variant="secondary" className="font-mono text-[10px]">
                                        {line.inventoryCode}
                                      </Badge>
                                      {line.sku && (
                                        <span className="text-[11px] font-mono text-muted-foreground">
                                          SKU: {line.sku}
                                        </span>
                                      )}
                                      {line.batchNumber && (
                                        <Badge variant="info" className="font-mono text-[10px]">
                                          Batch: {line.batchNumber}
                                        </Badge>
                                      )}
                                    </div>
                                    {line.originLocationCode && (
                                      <div className="text-[11px] text-muted-foreground">
                                        Picked from origin bin:{' '}
                                        <span className="font-mono">{line.originLocationCode}</span>
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                                    <Badge variant="outline">
                                      Dispatched: {formatQty(line.dispatchedQty)}{' '}
                                      {line.uomCode ?? ''}
                                    </Badge>
                                    {(line.prevIntactQty > 0 ||
                                      line.prevDamagedQty > 0 ||
                                      line.prevShortageQty > 0) && (
                                      <Badge variant="secondary">
                                        Prev: {formatQty(line.prevIntactQty)} ok
                                        {line.prevDamagedQty > 0
                                          ? ` / ${formatQty(line.prevDamagedQty)} dmg`
                                          : ''}
                                        {line.prevShortageQty > 0
                                          ? ` / ${formatQty(line.prevShortageQty)} short`
                                          : ''}
                                      </Badge>
                                    )}
                                    <Badge
                                      variant={isLineClosed ? 'success' : 'warning'}
                                      className="font-semibold"
                                    >
                                      In Transit: {formatQty(line.remainingInTransit)}{' '}
                                      {line.uomCode ?? ''}
                                    </Badge>
                                  </div>
                                </div>

                                {/* Quantity Inputs + Destination Bin */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
                                  {/* Intact Qty */}
                                  <div className="lg:col-span-3 space-y-1">
                                    <div className="flex items-center justify-between">
                                      <Label className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                                        Intact Qty (Available)
                                      </Label>
                                      {!isLineClosed && (
                                        <button
                                          type="button"
                                          className="text-[10px] font-mono text-primary hover:underline"
                                          onClick={() =>
                                            updateLine(line.key, {
                                              quantityReceivedIntact: formatRawDecimal(
                                                Math.max(
                                                  0,
                                                  line.remainingInTransit - damagedQty - shortageQty
                                                )
                                              ),
                                            })
                                          }
                                        >
                                          Fill Max
                                        </button>
                                      )}
                                    </div>
                                    <Input
                                      type="number"
                                      inputMode="decimal"
                                      step="0.0001"
                                      min="0"
                                      disabled={isLineClosed}
                                      value={line.quantityReceivedIntact}
                                      onChange={(e) =>
                                        updateLine(line.key, {
                                          quantityReceivedIntact: e.target.value,
                                        })
                                      }
                                      className={cn(
                                        'h-8 text-xs font-mono',
                                        v?.overReceipt && 'border-destructive ring-1 ring-destructive'
                                      )}
                                    />
                                  </div>

                                  {/* Damaged Qty */}
                                  <div className="lg:col-span-2 space-y-1">
                                    <Label className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                                      Damaged Qty
                                    </Label>
                                    <Input
                                      type="number"
                                      inputMode="decimal"
                                      step="0.0001"
                                      min="0"
                                      disabled={isLineClosed}
                                      value={line.quantityDamaged}
                                      onChange={(e) =>
                                        updateLine(line.key, {
                                          quantityDamaged: e.target.value,
                                        })
                                      }
                                      className={cn(
                                        'h-8 text-xs font-mono text-rose-600 dark:text-rose-400',
                                        v?.overReceipt && 'border-destructive ring-1 ring-destructive'
                                      )}
                                    />
                                  </div>

                                  {/* Shortage / Lost in Transit */}
                                  <div className="lg:col-span-3 space-y-1">
                                    <Label className="text-[11px] text-amber-700 dark:text-amber-400 font-medium flex items-center gap-1">
                                      <span>Shortage / Lost</span>
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <Info className="w-3 h-3 text-muted-foreground cursor-help" />
                                        </TooltipTrigger>
                                        <TooltipContent className="max-w-[240px]">
                                          Writes off missing units from IN_TRANSIT without adding to
                                          Available stock and logs an immutable SecurityAuditLog
                                          entry.
                                        </TooltipContent>
                                      </Tooltip>
                                    </Label>
                                    <Input
                                      type="number"
                                      inputMode="decimal"
                                      step="0.0001"
                                      min="0"
                                      disabled={isLineClosed}
                                      value={line.quantityShortage}
                                      onChange={(e) =>
                                        updateLine(line.key, {
                                          quantityShortage: e.target.value,
                                        })
                                      }
                                      className={cn(
                                        'h-8 text-xs font-mono text-amber-700 dark:text-amber-300',
                                        v?.overReceipt && 'border-destructive ring-1 ring-destructive'
                                      )}
                                    />
                                  </div>

                                  {/* Destination Receiving Bin */}
                                  <div className="lg:col-span-4 space-y-1">
                                    <Label className="text-[11px] text-muted-foreground font-medium">
                                      Destination Bin (Intact)
                                    </Label>
                                    <WarehouseLocationCombobox
                                      value={line.destinationLocationId}
                                      warehouseId={effectiveDestinationWarehouseId}
                                      disabled={isLineClosed || !effectiveDestinationWarehouseId}
                                      placeholder="General / Unbinned"
                                      onChange={(val) =>
                                        updateLine(line.key, { destinationLocationId: val })
                                      }
                                    />
                                  </div>
                                </div>

                                {/* Conditional Damage Quarantine & Notes */}
                                {damagedQty > 0 && (
                                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-rose-500/20 bg-rose-500/5 rounded-md p-2.5">
                                    <div className="md:col-span-4 space-y-1">
                                      <Label className="text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                                        Damaged / Quarantine Bin (Optional)
                                      </Label>
                                      <WarehouseLocationCombobox
                                        value={line.damagedLocationId}
                                        warehouseId={effectiveDestinationWarehouseId}
                                        disabled={!effectiveDestinationWarehouseId}
                                        placeholder="Same as Destination Bin"
                                        onChange={(val) =>
                                          updateLine(line.key, { damagedLocationId: val })
                                        }
                                      />
                                    </div>
                                    <div className="md:col-span-8 space-y-1">
                                      <Label className="text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                                        Damage Reason / Inspection Notes{' '}
                                        <span className="text-destructive">*</span>
                                      </Label>
                                      <Input
                                        placeholder="Describe transit damage (min 3 chars)..."
                                        value={line.damageNotes}
                                        onChange={(e) =>
                                          updateLine(line.key, { damageNotes: e.target.value })
                                        }
                                        className={cn(
                                          'h-8 text-xs',
                                          v?.missingDamageNotes &&
                                            'border-destructive ring-1 ring-destructive'
                                        )}
                                      />
                                    </div>
                                  </div>
                                )}

                                {/* Conditional Shortage Write-Off Notes */}
                                {shortageQty > 0 && (
                                  <div className="pt-2 border-t border-amber-500/20 bg-amber-500/5 rounded-md p-2.5 space-y-1">
                                    <Label className="text-[11px] text-amber-800 dark:text-amber-300 font-medium flex items-center gap-1.5">
                                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                      Shortage / Loss Justification (Audited){' '}
                                      <span className="text-destructive">*</span>
                                    </Label>
                                    <Input
                                      placeholder="Explain missing units / carrier claim reference (min 3 chars)..."
                                      value={line.shortageNotes}
                                      onChange={(e) =>
                                        updateLine(line.key, { shortageNotes: e.target.value })
                                      }
                                      className={cn(
                                        'h-8 text-xs',
                                        v?.missingShortageNotes &&
                                          'border-destructive ring-1 ring-destructive'
                                      )}
                                    />
                                  </div>
                                )}

                                {/* Line Footer Balance Indicator */}
                                {!isLineClosed && v && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-border/50">
                                    {v.overReceipt ? (
                                      <span className="text-destructive font-medium flex items-center gap-1">
                                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                        Total ({formatQty(v.totalClear)}) exceeds remaining in
                                        transit ({formatQty(line.remainingInTransit)}).
                                      </span>
                                    ) : (
                                      <span className="text-muted-foreground font-mono">
                                        Accounting for {formatQty(v.totalClear)} of{' '}
                                        {formatQty(line.remainingInTransit)} {line.uomCode ?? ''}
                                      </span>
                                    )}
                                    <span className="font-mono text-muted-foreground">
                                      Remaining in transit after receipt:{' '}
                                      <strong
                                        className={cn(
                                          v.afterRemaining > 0
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-emerald-600 dark:text-emerald-400'
                                        )}
                                      >
                                        {formatQty(v.afterRemaining)}
                                      </strong>
                                    </span>
                                  </div>
                                )}
                              </CardContent>
                            </Card>
                          );
                        })}
                      </div>

                      <Separator />

                      <div className="space-y-1.5">
                        <Label htmlFor="receipt-notes" className="text-xs font-medium">
                          Overall Inspection &amp; Delivery Notes
                        </Label>
                        <Textarea
                          id="receipt-notes"
                          placeholder="e.g. Carrier manifest signed, pallet #2 inspected at dock B..."
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          rows={2}
                        />
                      </div>
                    </TabsContent>

                    {/* TAB 2: RECEIPT HISTORY */}
                    <TabsContent value="history" className="mt-3">
                      {dispatchDetail.receipts.length === 0 ? (
                        <Card className="border-dashed">
                          <CardContent className="py-10 text-center space-y-1.5">
                            <PackageX className="w-7 h-7 mx-auto text-muted-foreground/60" />
                            <p className="text-xs font-medium">No Transfer Receipts Posted Yet</p>
                            <p className="text-[11px] text-muted-foreground">
                              Once goods are received against {dispatchDetail.transactionNumber},
                              each receipt document and line breakdown will appear here.
                            </p>
                          </CardContent>
                        </Card>
                      ) : (
                        <div className="space-y-3">
                          {dispatchDetail.receipts.map((rec) => (
                            <Card key={rec.id}>
                              <CardContent className="p-3.5 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="outline" className="font-mono text-xs">
                                      {rec.transactionNumber}
                                    </Badge>
                                    <Badge variant="success" className="text-[10px]">
                                      {rec.status}
                                    </Badge>
                                    <span className="text-[11px] text-muted-foreground">
                                      {new Date(rec.postedAt || rec.transactionDate).toLocaleString()}
                                    </span>
                                    {rec.postedByEmployeeName && (
                                      <span className="text-[11px] text-muted-foreground">
                                        • By{' '}
                                        <span className="text-foreground font-medium">
                                          {rec.postedByEmployeeName}
                                        </span>
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                                    {rec.isRecall ? (
                                      <Badge variant="warning">
                                        Recalled to Source: {formatQty(rec.totalReturned ?? '0')}
                                      </Badge>
                                    ) : (
                                      <Badge variant="success">
                                        Intact: {formatQty(rec.totalIntact)}
                                      </Badge>
                                    )}
                                    {toNum(rec.totalDamaged) > 0 && (
                                      <Badge variant="destructive">
                                        Damaged: {formatQty(rec.totalDamaged)}
                                      </Badge>
                                    )}
                                    {toNum(rec.totalShortage) > 0 && (
                                      <Badge variant="warning">
                                        Shortage: {formatQty(rec.totalShortage)}
                                      </Badge>
                                    )}
                                  </div>
                                </div>

                                {rec.notes && (
                                  <p className="text-[11px] text-muted-foreground italic">
                                    &ldquo;{rec.notes}&rdquo;
                                  </p>
                                )}

                                <div className="border rounded-md overflow-hidden">
                                  <Table>
                                    <TableHeader>
                                      <TableRow className="bg-muted/30">
                                        <TableHead className="h-8 text-[11px]">Item</TableHead>
                                        <TableHead className="h-8 text-[11px]">Bin</TableHead>
                                        <TableHead className="h-8 text-[11px] text-right">
                                          {rec.isRecall ? 'Recalled' : 'Intact'}
                                        </TableHead>
                                        <TableHead className="h-8 text-[11px] text-right">
                                          Damaged
                                        </TableHead>
                                        <TableHead className="h-8 text-[11px] text-right">
                                          Shortage
                                        </TableHead>
                                        <TableHead className="h-8 text-[11px]">Notes</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {rec.lines.map((rl, rIdx) => (
                                        <TableRow key={`${rec.id}-${rl.inventoryItemId}-${rIdx}`}>
                                          <TableCell className="py-1.5 text-xs">
                                            <div className="font-medium">{rl.itemName}</div>
                                            <div className="text-[10px] font-mono text-muted-foreground">
                                              {rl.inventoryCode}
                                              {rl.batchNumber ? ` • Batch ${rl.batchNumber}` : ''}
                                            </div>
                                          </TableCell>
                                          <TableCell className="py-1.5 text-[11px] font-mono text-muted-foreground">
                                            {rl.locationCode || '—'}
                                          </TableCell>
                                          <TableCell className="py-1.5 text-xs font-mono text-right text-emerald-600 dark:text-emerald-400">
                                            {rec.isRecall
                                              ? formatQty(rl.quantityReturned ?? '0')
                                              : formatQty(rl.quantityIntact)}
                                          </TableCell>
                                          <TableCell className="py-1.5 text-xs font-mono text-right text-rose-600 dark:text-rose-400">
                                            {formatQty(rl.quantityDamaged)}
                                          </TableCell>
                                          <TableCell className="py-1.5 text-xs font-mono text-right text-amber-600 dark:text-amber-400">
                                            {formatQty(rl.quantityShortage)}
                                          </TableCell>
                                          <TableCell className="py-1.5 text-[11px] text-muted-foreground max-w-[200px] truncate">
                                            {rl.notes || '—'}
                                          </TableCell>
                                        </TableRow>
                                      ))}
                                    </TableBody>
                                  </Table>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      )}
                    </TabsContent>
                  </Tabs>
                </>
              )}
            </div>

            {/* Sticky Footer */}
            <DialogFooter className="px-4 sm:px-6 py-3.5 border-t border-border bg-muted/20 flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0">
              <div className="text-xs text-muted-foreground font-mono text-center sm:text-left">
                {dispatchDetail ? (
                  <>
                    {totals.activeLines} {totals.activeLines === 1 ? 'line' : 'lines'} •{' '}
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {formatQty(totals.intact)} intact
                    </span>
                    {totals.damaged > 0 && (
                      <>
                        {' '}
                        •{' '}
                        <span className="text-rose-600 dark:text-rose-400">
                          {formatQty(totals.damaged)} damaged
                        </span>
                      </>
                    )}
                    {totals.shortage > 0 && (
                      <>
                        {' '}
                        •{' '}
                        <span className="text-amber-600 dark:text-amber-400">
                          {formatQty(totals.shortage)} shortage
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  'No dispatch selected'
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    isLoadingDetail ||
                    !dispatchDetail ||
                    isSettled ||
                    totals.totalCleared <= 0 ||
                    totals.hasValidationError
                  }
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Confirm Receipt
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
