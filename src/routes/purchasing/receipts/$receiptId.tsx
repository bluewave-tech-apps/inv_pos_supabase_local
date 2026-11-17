/**
 * Purchase Receipt Details & Quality Inspection View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/receipts/$receiptId
 */

import React, { useState } from 'react';
import { createFileRoute, Link, useParams } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Truck,
  Building,
  Warehouse as WarehouseIcon,
  Users,
  Calendar,
  FileText,
  AlertCircle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Boxes,
  Database,
  History,
  Barcode,
  RotateCcw,
  AlertTriangle,
  PackagePlus,
  Link2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  getPurchaseReceiptServerFn,
  postPurchaseReceiptServerFn,
  reassignReceiptWarehouseServerFn,
} from '@/modules/purchasing/api/purchase-receiving.api';
import {
  getReceiptInspectionsServerFn,
  recordLineInspectionServerFn,
} from '@/modules/purchasing/api/quality-inspections.api';
import {
  createReceiptReversalServerFn,
  getReversalsForReceiptServerFn,
} from '@/modules/purchasing/api/receipt-reversals.api';
import { QualityInspectionModal } from '@/modules/purchasing/components/inspection/QualityInspectionModal';
import { ReceiptPostingConfirmationDialog } from '@/modules/purchasing/components/receiving/ReceiptPostingConfirmationDialog';
import { ReceiptReversalDialog } from '@/modules/purchasing/components/reversals/ReceiptReversalDialog';
import {
  AssociateInventoryItemModal,
  type AssociateInventoryLineContext,
} from '@/modules/purchasing/components/receiving/AssociateInventoryItemModal';
import { VirtualTransitWarehouseBanner } from '@/modules/purchasing/components/receiving/VirtualTransitWarehouseBanner';
import type { PurchaseReceiptStatus } from '@/modules/purchasing/types/purchasing.types';
import type { QualityInspectionInput } from '@/modules/purchasing/schemas/quality-inspection.schema';

export const Route = createFileRoute('/purchasing/receipts/$receiptId')({
  component: PurchaseReceiptDetailsPage,
});

function PurchaseReceiptDetailsPage() {
  const { receiptId } = useParams({ from: '/purchasing/receipts/$receiptId' });
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Inspection modal state
  const [inspectingLine, setInspectingLine] = useState<{
    purchaseReceiptLineId: string;
    productName: string;
    sku: string;
    inspectedQuantity: string;
    initialAccepted?: string;
    initialDamagedStock?: string;
    initialDamagedRejected?: string;
    initialRejected?: string;
    initialQuarantine?: string;
  } | null>(null);

  // Posting confirmation modal state
  const [isPostingModalOpen, setIsPostingModalOpen] = useState(false);

  // Reversal dialog state
  const [isReversalModalOpen, setIsReversalModalOpen] = useState(false);

  // Associate / Onboard Inventory Item modal state
  const [associatingLine, setAssociatingLine] = useState<AssociateInventoryLineContext | null>(null);

  // Query Receipt
  const {
    data: receipt,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['purchase-receipt', receiptId],
    queryFn: () => getPurchaseReceiptServerFn({ data: receiptId }),
  });

  // Query Inspection History
  const { data: inspectionHistory } = useQuery({
    queryKey: ['receipt-inspections', receiptId],
    queryFn: () => getReceiptInspectionsServerFn({ data: receiptId }),
    enabled: Boolean(receiptId),
  });

  // Query Reversal History
  const { data: reversalsHistory } = useQuery({
    queryKey: ['receipt-reversals', receiptId],
    queryFn: () => getReversalsForReceiptServerFn({ data: receiptId }),
    enabled: Boolean(receiptId),
  });

  // Record Inspection Mutation
  const inspectMutation = useMutation({
    mutationFn: async (data: QualityInspectionInput) => {
      setErrorMessage(null);
      return await recordLineInspectionServerFn({ data });
    },
    onSuccess: () => {
      setInspectingLine(null);
      queryClient.invalidateQueries({ queryKey: ['purchase-receipt', receiptId] });
      queryClient.invalidateQueries({ queryKey: ['receipt-inspections', receiptId] });
    },
    onError: (err: unknown) => {
      setErrorMessage(err instanceof Error ? err.message : 'Inspection recording failed.');
    },
  });

  // Post Receipt Mutation
  const postMutation = useMutation({
    mutationFn: async (idempotencyKey: string) => {
      setErrorMessage(null);
      return await postPurchaseReceiptServerFn({
        data: {
          purchaseReceiptId: receiptId,
          idempotencyKey,
        },
      });
    },
    onSuccess: () => {
      setIsPostingModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['purchase-receipt', receiptId] });
      queryClient.invalidateQueries({ queryKey: ['purchase-receipts'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (err: unknown) => {
      setErrorMessage(err instanceof Error ? err.message : 'Receipt posting failed.');
    },
  });

  // Reversal Mutation
  const reversalMutation = useMutation({
    mutationFn: async (data: any) => {
      setErrorMessage(null);
      return await createReceiptReversalServerFn({ data });
    },
    onSuccess: () => {
      setIsReversalModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['purchase-receipt', receiptId] });
      queryClient.invalidateQueries({ queryKey: ['receipt-reversals', receiptId] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (err: unknown) => {
      setErrorMessage(err instanceof Error ? err.message : 'Reversal failed.');
    },
  });

  // Reassign Warehouse Mutation (recovery from WH-TRANSIT-VIRTUAL)
  const reassignWarehouseMutation = useMutation({
    mutationFn: async (warehouseId: string) => {
      setErrorMessage(null);
      return await reassignReceiptWarehouseServerFn({
        data: {
          purchaseReceiptId: receiptId,
          warehouseId,
          alsoUpdatePoIfTransit: true,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-receipt', receiptId] });
      queryClient.invalidateQueries({ queryKey: ['purchase-receipts'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      if (receipt?.purchaseOrderId) {
        queryClient.invalidateQueries({ queryKey: ['purchase-order', receipt.purchaseOrderId] });
      }
    },
    onError: (err: unknown) => {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to switch warehouse.');
    },
  });

  if (isLoading) {
    return (
      <div className="container mx-auto p-6 max-w-7xl">
        <div className="p-12 text-center text-muted-foreground">Loading receipt details...</div>
      </div>
    );
  }

  if (!receipt) {
    return (
      <div className="container mx-auto p-6 max-w-7xl">
        <div className="p-12 text-center text-muted-foreground">Goods Receipt not found.</div>
      </div>
    );
  }

  const isDraft = receipt.status === 'DRAFT';
  const isPosted = receipt.status === 'POSTED';
  const isReversed = receipt.status === 'REVERSED';
  const missingInventoryLines = receipt.lines.filter((l) => !l.inventoryItemId);

  const openAssociateModalForLine = (line: (typeof receipt.lines)[number]) => {
    setAssociatingLine({
      lineNumber: line.lineNumber,
      productId: line.productId,
      productName: line.productName,
      sku: line.sku,
      variantId: line.variantId ?? null,
      purchaseOrderLineId: line.purchaseOrderLineId,
      purchaseReceiptLineId: line.id,
      baseUomId: line.baseUomId ?? null,
      baseUomCode: line.baseUomCode ?? null,
      baseUomName: line.baseUomName ?? null,
      trackBatchLot: line.trackBatchLot,
      trackSerialNumber: line.trackSerialNumber,
      trackExpiration: line.trackExpiration,
    });
  };

  const getStatusBadge = (status: PurchaseReceiptStatus) => {
    switch (status) {
      case 'DRAFT':
        return (
          <Badge variant="outline" className="bg-slate-500/10 text-slate-600 border-slate-300 gap-1">
            <Clock className="h-3 w-3" /> Draft
          </Badge>
        );
      case 'POSTED':
        return (
          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-300 gap-1">
            <CheckCircle2 className="h-3 w-3" /> Posted
          </Badge>
        );
      case 'REVERSED':
        return (
          <Badge variant="outline" className="bg-purple-500/10 text-purple-600 border-purple-300 gap-1">
            <RotateCcw className="h-3 w-3" /> Reversed
          </Badge>
        );
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-7xl">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <Link to="/purchasing/receipts">
            <Button variant="ghost" size="icon" className="h-9 w-9">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight font-mono">{receipt.receiptNumber}</h1>
              {getStatusBadge(receipt.status)}
              <Badge
                variant="outline"
                className={
                  receipt.inspectionStatus === 'PASSED'
                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-300'
                    : receipt.inspectionStatus === 'FAILED'
                    ? 'bg-destructive/10 text-destructive border-destructive/30'
                    : 'bg-muted text-muted-foreground'
                }
              >
                QA: {receipt.inspectionStatus}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Goods Receipt Note (GRN) • Received on{' '}
              {new Date(receipt.receivedDate).toLocaleDateString()}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {isDraft && (
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
              disabled={
                missingInventoryLines.length > 0 || Boolean(receipt.isVirtualTransitWarehouse)
              }
              title={
                receipt.isVirtualTransitWarehouse
                  ? 'Switch from Virtual Transit Warehouse to a physical warehouse before posting'
                  : missingInventoryLines.length > 0
                  ? 'Associate or create Inventory Items for all lines before posting'
                  : undefined
              }
              onClick={() => setIsPostingModalOpen(true)}
            >
              <Lock className="h-4 w-4" />
              Post to Inventory
            </Button>
          )}

          {isPosted && (
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="gap-1.5 py-1 px-3">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Ledger Tx #{receipt.inventoryTransactionId?.slice(0, 8)}
              </Badge>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:bg-destructive/10 border-destructive/30 gap-1.5"
                onClick={() => setIsReversalModalOpen(true)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Initiate Reversal
              </Button>
            </div>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg flex items-center gap-3 text-sm">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {isDraft && receipt.isVirtualTransitWarehouse && (
        <VirtualTransitWarehouseBanner
          branchId={receipt.branchId}
          branchName={receipt.branchName}
          currentWarehouseName={receipt.warehouseName}
          entityLabel="Goods Receipt"
          onReassignWarehouse={async (newWhId) => {
            await reassignWarehouseMutation.mutateAsync(newWhId);
          }}
          isReassigning={reassignWarehouseMutation.isPending}
        />
      )}

      {isDraft && missingInventoryLines.length > 0 && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-semibold">
                {missingInventoryLines.length}{' '}
                {missingInventoryLines.length === 1 ? 'line is' : 'lines are'} missing an Inventory
                Item association
              </p>
              <p className="text-xs opacity-90">
                Posting to inventory is blocked until every line is associated with an Inventory
                Item. Link an existing item or create one below.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-amber-500/50 bg-background hover:bg-amber-500/10 gap-1.5 shrink-0"
            onClick={() => openAssociateModalForLine(missingInventoryLines[0])}
          >
            <PackagePlus className="h-4 w-4 text-amber-600" />
            Fix Line #{missingInventoryLines[0].lineNumber}
          </Button>
        </div>
      )}

      {/* Overview Metadata Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="shadow-sm">
          <CardContent className="pt-4 space-y-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Users className="h-3.5 w-3.5" /> Supplier
            </span>
            <div className="font-semibold text-foreground truncate">{receipt.supplierName}</div>
            <div className="text-xs text-muted-foreground">Code: {receipt.supplierCode}</div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="pt-4 space-y-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <WarehouseIcon className="h-3.5 w-3.5" /> Destination Warehouse
            </span>
            <div className="font-semibold text-foreground truncate flex items-center gap-1.5">
              <span className="truncate">{receipt.warehouseName}</span>
              {receipt.isVirtualTransitWarehouse && (
                <Badge variant="destructive" className="text-[10px] py-0 px-1.5 shrink-0">
                  Virtual Transit
                </Badge>
              )}
            </div>
            <div className="text-xs text-muted-foreground">Branch: {receipt.branchName}</div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="pt-4 space-y-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <FileText className="h-3.5 w-3.5" /> Purchase Order
            </span>
            <div className="font-mono font-semibold text-primary">
              <Link
                to="/purchasing/orders/$orderId"
                params={{ orderId: receipt.purchaseOrderId }}
                className="hover:underline"
              >
                {receipt.poNumber}
              </Link>
            </div>
            {receipt.deliveryNoteNumber && (
              <div className="text-xs text-muted-foreground">Waybill: {receipt.deliveryNoteNumber}</div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="pt-4 space-y-1">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Database className="h-3.5 w-3.5" /> Receipt Status
            </span>
            <div className="font-semibold text-foreground">{receipt.status}</div>
            <div className="text-xs text-muted-foreground">
              {receipt.postedAt
                ? `Posted on ${new Date(receipt.postedAt).toLocaleString()}`
                : 'Awaiting posting'}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Line Items Table */}
      <Card className="shadow-sm">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold">Receipt Line Items ({receipt.lines.length})</CardTitle>
            <p className="text-xs text-muted-foreground">
              Review received quantities, UOM conversion snapshots, and QA classifications
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="min-w-[180px]">Product / Item</TableHead>
                  <TableHead className="w-32 text-center">UOM / Factor</TableHead>
                  <TableHead className="w-28 text-right">Received</TableHead>
                  <TableHead className="w-28 text-right">Base Qty</TableHead>
                  <TableHead className="w-24 text-right text-emerald-600">Accepted</TableHead>
                  <TableHead className="w-24 text-right text-amber-600">Damaged</TableHead>
                  <TableHead className="w-24 text-right text-purple-600">Quarantine</TableHead>
                  <TableHead className="w-24 text-right text-red-600">Rejected</TableHead>
                  <TableHead className="w-28 text-center">QA Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipt.lines.map((line) => (
                  <TableRow key={line.id} className="hover:bg-muted/30">
                    <TableCell className="text-center font-mono text-muted-foreground">
                      {line.lineNumber}
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-foreground">{line.productName}</div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                        <span className="font-mono">SKU: {line.sku}</span>
                        {line.inventoryItemId ? (
                          <Badge
                            variant="outline"
                            className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px] py-0 px-1.5 font-mono gap-1"
                          >
                            <Link2 className="h-2.5 w-2.5" />
                            {line.inventoryCode || `INV #${line.inventoryItemId}`}
                          </Badge>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className="bg-amber-500/10 text-amber-600 border-amber-500/40 text-[10px] py-0 px-1.5 gap-1"
                            >
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Missing Inventory Item
                            </Badge>
                            {isDraft && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-5 px-1.5 text-[10px] border-amber-500/50 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 gap-1"
                                onClick={() => openAssociateModalForLine(line)}
                              >
                                <PackagePlus className="h-2.5 w-2.5" />
                                Associate / Add Item
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="text-sm font-medium">{line.receivingUomName}</div>
                      <div className="text-[11px] text-muted-foreground">
                        (×{Number(line.conversionFactorSnapshot).toFixed(2)})
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono font-medium">
                      {Number(line.receivedQuantity).toFixed(4)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold">
                      {Number(line.receivedBaseQuantity).toFixed(4)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-emerald-600">
                      {Number(line.acceptedBaseQuantity).toFixed(4)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-amber-600">
                      {Number(line.damagedStockBaseQuantity).toFixed(4)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-purple-600">
                      {Number(line.quarantineBaseQuantity).toFixed(4)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-red-600">
                      {(
                        Number(line.damagedRejectedBaseQuantity) + Number(line.rejectedBaseQuantity)
                      ).toFixed(4)}
                    </TableCell>
                    <TableCell className="text-center">
                      {isDraft ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1"
                          onClick={() =>
                            setInspectingLine({
                              purchaseReceiptLineId: line.id,
                              productName: line.productName,
                              sku: line.sku,
                              inspectedQuantity: line.receivedBaseQuantity,
                              initialAccepted: line.acceptedBaseQuantity,
                              initialDamagedStock: line.damagedStockBaseQuantity,
                              initialDamagedRejected: line.damagedRejectedBaseQuantity,
                              initialRejected: line.rejectedBaseQuantity,
                              initialQuarantine: line.quarantineBaseQuantity,
                            })
                          }
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                          Classify QA
                        </Button>
                      ) : (
                        <Badge variant="outline" className="text-xs">
                          {line.inspectionStatus}
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Quality Inspection Audit Log Section */}
      {inspectionHistory && inspectionHistory.length > 0 && (
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <History className="h-4 w-4 text-primary" />
              Inspection Audit Trail ({inspectionHistory.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {inspectionHistory.map((ins) => (
                <div
                  key={ins.id}
                  className="p-3 rounded-lg border bg-muted/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-sm"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">{ins.productName}</span>
                      <Badge variant="outline" className="text-xs">
                        {ins.status}
                      </Badge>
                      {ins.reasonCode && (
                        <span className="text-xs text-muted-foreground font-mono">
                          [{ins.reasonCode}]
                        </span>
                      )}
                    </div>
                    {ins.notes && (
                      <p className="text-xs text-muted-foreground italic">"{ins.notes}"</p>
                    )}
                  </div>

                  <div className="text-right text-xs text-muted-foreground">
                    <div>Inspector: {ins.inspectorName}</div>
                    <div>{new Date(ins.createdAt).toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Reversals Audit Log Section */}
      {reversalsHistory && reversalsHistory.length > 0 && (
        <Card className="shadow-sm border-destructive/20">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold text-destructive flex items-center gap-2">
              <RotateCcw className="h-4 w-4" />
              Compensating Goods Reversal Documents ({reversalsHistory.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {reversalsHistory.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3 rounded-lg border bg-destructive/5 border-destructive/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-sm"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-foreground">
                        {rev.reversalNumber}
                      </span>
                      <span className="text-xs text-muted-foreground">• Date: {rev.reversalDate}</span>
                    </div>
                    <p className="text-xs text-muted-foreground italic">"{rev.reversalReason}"</p>
                    <div className="flex items-center gap-2 text-xs">
                      {rev.lines.map((l: any, idx: number) => (
                        <span key={idx} className="font-medium text-destructive">
                          {l.productName}: -{l.reversedBaseQuantity} Base Units
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="text-right text-xs text-muted-foreground">
                    <div>Reversed By: {rev.reversedByName || 'Authorized User'}</div>
                    <div>{new Date(rev.createdAt).toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quality Inspection Modal */}
      <QualityInspectionModal
        isOpen={Boolean(inspectingLine)}
        onClose={() => setInspectingLine(null)}
        lineData={inspectingLine}
        onSubmit={async (input) => {
          await inspectMutation.mutateAsync(input);
        }}
        isSubmitting={inspectMutation.isPending}
      />

      {/* Posting Confirmation Dialog */}
      <ReceiptPostingConfirmationDialog
        isOpen={isPostingModalOpen}
        onClose={() => setIsPostingModalOpen(false)}
        receipt={receipt}
        onConfirm={async (idempKey) => {
          await postMutation.mutateAsync(idempKey);
        }}
        isPosting={postMutation.isPending}
      />

      {/* Receipt Reversal Dialog */}
      <ReceiptReversalDialog
        isOpen={isReversalModalOpen}
        onClose={() => setIsReversalModalOpen(false)}
        receipt={receipt}
        onSubmit={async (data) => {
          await reversalMutation.mutateAsync(data);
        }}
        isSubmitting={reversalMutation.isPending}
      />

      {/* Associate / Quick-Onboard Inventory Item Modal */}
      <AssociateInventoryItemModal
        isOpen={Boolean(associatingLine)}
        onClose={() => setAssociatingLine(null)}
        line={associatingLine}
        warehouseId={receipt.warehouseId}
        warehouseName={receipt.warehouseName}
        onAssociated={() => {
          setErrorMessage(null);
          queryClient.invalidateQueries({ queryKey: ['purchase-receipt', receiptId] });
          queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
          queryClient.invalidateQueries({ queryKey: ['inventory-items'] });
        }}
      />
    </div>
  );
}
