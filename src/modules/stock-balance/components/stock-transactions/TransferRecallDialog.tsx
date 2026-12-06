/**
 * Standalone Transfer Dispatch Recall (Return to Source) Dialog
 * Feature: 007-stock-balance-engine (FR-029 compliant transit recall)
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Undo2,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  getTransferDispatchDetailServerFn,
  postTransferReturnToSourceServerFn,
} from '../../api/stock-transactions.server';
import type { TransferDispatchOrderDetailDTO } from '../../types/stock-balance.types';

interface TransferRecallDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  targetDispatch?: {
    id: string;
    transactionNumber: string;
    warehouseName?: string;
    destinationWarehouseName?: string | null;
  } | null;
}

function formatQty(val: string | number | undefined | null): string {
  const n = typeof val === 'number' ? val : parseFloat(val || '0');
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

export function TransferRecallDialog({
  isOpen,
  onClose,
  onSuccess,
  targetDispatch,
}: TransferRecallDialogProps) {
  const queryClient = useQueryClient();
  const [recallReason, setRecallReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setRecallReason('');
    setErrorMessage(null);
    setSuccessMessage(null);
  }, [isOpen, targetDispatch?.id]);

  const {
    data: dispatchDetail,
    isLoading: isLoadingDetail,
    isError: isDetailError,
    error: detailError,
  } = useQuery<TransferDispatchOrderDetailDTO | null>({
    queryKey: ['transfer-dispatch-detail', targetDispatch?.id ?? ''],
    queryFn: () =>
      getTransferDispatchDetailServerFn({
        data: { dispatchTransactionId: targetDispatch!.id },
      }),
    enabled: isOpen && Boolean(targetDispatch?.id),
    staleTime: 5_000,
  });

  const recallableLines = useMemo(
    () =>
      (dispatchDetail?.lines ?? []).filter(
        (l) => parseFloat(l.quantityRemainingInTransit || '0') > 0
      ),
    [dispatchDetail]
  );

  const hasRemainingTransit =
    Boolean(dispatchDetail) &&
    parseFloat(dispatchDetail!.totalRemainingInTransitQty || '0') > 0 &&
    recallableLines.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetDispatch) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    if (recallReason.trim().length < 5) {
      setErrorMessage(
        'Please provide a detailed business justification reason (minimum 5 characters).'
      );
      return;
    }

    if (!hasRemainingTransit) {
      setErrorMessage('This dispatch has no remaining in-transit stock to recall.');
      return;
    }

    setIsSubmitting(true);
    try {
      const idempotencyKey = `idemp-td-recall-${targetDispatch.id}-${Date.now()}`;
      const result = await postTransferReturnToSourceServerFn({
        data: {
          dispatchTransactionId: targetDispatch.id,
          recallReason: recallReason.trim(),
          idempotencyKey,
        },
      });

      const msg = `Transit stock recalled to source via ${result.transactionNumber}.`;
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
      setErrorMessage(err?.message || 'Failed to recall transfer dispatch to source');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5 pr-6">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
              <Undo2 className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle>Recall Transfer Dispatch to Source</DialogTitle>
              <DialogDescription className="mt-0.5">
                Return 100% of remaining in-transit stock back to the original source warehouse bins.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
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
                  {(detailError as Error)?.message || 'Failed to load dispatch details.'}
                </AlertDescription>
              </Alert>
            )}

            {targetDispatch && (
              <div className="p-3.5 bg-muted/40 rounded-lg border space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Dispatch #:</span>
                    <Badge variant="outline" className="font-mono font-semibold">
                      {targetDispatch.transactionNumber}
                    </Badge>
                  </div>
                  {dispatchDetail && (
                    <Badge variant="info" className="font-mono text-[11px]">
                      {formatQty(dispatchDetail.totalRemainingInTransitQty)} in transit
                    </Badge>
                  )}
                </div>

                {dispatchDetail ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Badge variant="secondary" className="font-mono text-[11px]">
                      {dispatchDetail.originWarehouse.warehouseCode} •{' '}
                      {dispatchDetail.originWarehouse.name}
                    </Badge>
                    <ArrowLeft className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {dispatchDetail.destinationWarehouse.warehouseCode} •{' '}
                      {dispatchDetail.destinationWarehouse.name} (IN_TRANSIT)
                    </Badge>
                  </div>
                ) : (
                  targetDispatch.warehouseName && (
                    <div className="text-muted-foreground">
                      Origin: <span className="text-foreground">{targetDispatch.warehouseName}</span>
                      {targetDispatch.destinationWarehouseName
                        ? ` ← Destination: ${targetDispatch.destinationWarehouseName}`
                        : ''}
                    </div>
                  )
                )}
              </div>
            )}

            {isLoadingDetail ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-muted-foreground border rounded-lg">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span>Loading remaining in-transit items and original source bins...</span>
              </div>
            ) : dispatchDetail && !hasRemainingTransit ? (
              <Alert variant="warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  Dispatch <strong>{dispatchDetail.transactionNumber}</strong> has no remaining
                  in-transit stock to recall (status: {dispatchDetail.receiptStatus}).
                </AlertDescription>
              </Alert>
            ) : recallableLines.length > 0 ? (
              <div className="border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30">
                      <TableHead className="h-8 text-[11px]">Item / Batch</TableHead>
                      <TableHead className="h-8 text-[11px]">Restore To Bin</TableHead>
                      <TableHead className="h-8 text-[11px] text-right">
                        Qty To Recall
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recallableLines.map((line) => (
                      <TableRow key={`${line.inventoryItemId}::${line.batchId ?? 'NONE'}`}>
                        <TableCell className="py-2 text-xs">
                          <div className="font-medium">{line.itemName}</div>
                          <div className="text-[10px] font-mono text-muted-foreground">
                            {line.inventoryCode}
                            {line.sku ? ` • ${line.sku}` : ''}
                            {line.batchNumber ? ` • Batch ${line.batchNumber}` : ''}
                          </div>
                        </TableCell>
                        <TableCell className="py-2 text-xs font-mono text-muted-foreground">
                          {line.originLocationCode || 'Default / Unassigned'}
                        </TableCell>
                        <TableCell className="py-2 text-xs font-mono font-semibold text-right text-amber-600 dark:text-amber-400">
                          {formatQty(line.quantityRemainingInTransit)}
                          {line.uomCode ? ` ${line.uomCode}` : ''}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : null}

            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Per audit policy (FR-029), the original dispatch document remains immutable.
                Confirming will post an auditable compensating <strong>TRANSFER_RECEIPT</strong>{' '}
                (<code>TRANSFER_DISPATCH_RECALL</code>) clearing 100% of remaining{' '}
                <strong>IN_TRANSIT</strong> stock and restoring origin <strong>AVAILABLE</strong>{' '}
                balances.
              </span>
            </div>

            <div className="space-y-2">
              <Label htmlFor="recall-reason">
                Business Justification / Recall Reason <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="recall-reason"
                rows={3}
                placeholder="e.g. Dispatched wrong warehouse or quantities before carrier pickup"
                value={recallReason}
                onChange={(e) => setRecallReason(e.target.value)}
                disabled={isSubmitting || isLoadingDetail || !hasRemainingTransit}
                required
                minLength={5}
              />
            </div>
          </div>

          <DialogFooter className="px-6 py-3.5 border-t border-border bg-muted/20 shrink-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || isLoadingDetail || !hasRemainingTransit}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Confirm Recall to Source
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
