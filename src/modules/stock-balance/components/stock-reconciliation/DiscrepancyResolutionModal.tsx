/**
 * Discrepancy Resolution & Adjustment Approval Dialog
 * Feature: 007-stock-balance-engine (US8 / T058)
 */

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, AlertTriangle, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { approveReconciliationAdjustmentServerFn } from '../../api/stock-reconciliations.server';
import type { ReconciliationDTO } from '../../types/stock-balance.types';
import { invalidateStockQueries } from '../../utils/invalidate-stock-queries';

interface DiscrepancyResolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  reconciliation: ReconciliationDTO | null;
}

export function DiscrepancyResolutionModal({
  isOpen,
  onClose,
  onSuccess,
  reconciliation,
}: DiscrepancyResolutionModalProps) {
  const queryClient = useQueryClient();
  const [approvalNotes, setApprovalNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!reconciliation) return null;

  const discrepantLines = reconciliation.lines.filter((l) => l.hasVariance && !l.isResolved);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!approvalNotes.trim() || approvalNotes.trim().length < 3) {
      setErrorMessage('Please provide a mandatory approval justification note.');
      return;
    }

    setIsSubmitting(true);
    try {
      const idempotencyKey = `idemp-adj-${reconciliation.id}-${Date.now()}`;
      await approveReconciliationAdjustmentServerFn({
        data: {
          reconciliationId: reconciliation.id,
          idempotencyKey,
          approvalNotes: approvalNotes.trim(),
        },
      });

      await invalidateStockQueries(queryClient);
      setSuccessMessage(
        `Discrepancy adjustment document approved and posted successfully! Stock balances synchronized.`
      );
      setTimeout(() => {
        onSuccess?.();
        onClose();
        setApprovalNotes('');
      }, 1300);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to approve reconciliation adjustment');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <DialogTitle>Resolve Stock Discrepancy Variances</DialogTitle>
          </div>
          <DialogDescription>
            Audit variance lines and authorize a formal STOCK_RECONCILIATION transaction to synchronize physical and perpetual balances.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 flex-1 overflow-y-auto pr-1">
          {errorMessage && (
            <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 text-sm rounded-md flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="p-3 bg-muted/40 rounded-lg border space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Audit Document:</span>
              <span className="font-mono font-semibold">{reconciliation.reconciliationNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Warehouse:</span>
              <span className="font-medium">{reconciliation.warehouseName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Discrepant Lines:</span>
              <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 text-xs">
                {discrepantLines.length} item(s) to adjust
              </Badge>
            </div>
          </div>

          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Direct silent balance modifications are strictly prohibited. An authoritative <strong>STOCK_RECONCILIATION</strong> transaction will be posted to the immutable ledger with full audit traceability.
            </span>
          </div>

          {/* Discrepancy Table */}
          <div className="border rounded-md overflow-hidden bg-card">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Cached On-Hand</TableHead>
                  <TableHead className="text-right">Audited / Actual</TableHead>
                  <TableHead className="text-right">Adjustment Delta</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {discrepantLines.map((line) => {
                  const target = line.physicalCountedQty || line.ledgerCalculatedOnHand;
                  const delta = parseFloat(target) - parseFloat(line.balanceOnHand);
                  const isPositive = delta > 0;

                  return (
                    <TableRow key={line.id} className="text-xs">
                      <TableCell>
                        <div className="font-medium">{line.itemName}</div>
                        <div className="font-mono text-muted-foreground text-[11px]">
                          {line.inventoryCode}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {parseFloat(line.balanceOnHand).toFixed(4)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-medium">
                        {parseFloat(target).toFixed(4)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold">
                        <span className={isPositive ? 'text-emerald-600' : 'text-rose-600'}>
                          {isPositive ? `+${delta.toFixed(4)}` : delta.toFixed(4)}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="space-y-2">
            <Label htmlFor="approval-notes">
              Mandatory Approval Justification Notes <span className="text-destructive">*</span>
            </Label>
            <Input
              id="approval-notes"
              placeholder="e.g. Discrepancy verified against physical count and authorized for adjustment"
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              required
              minLength={3}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Authorize Adjustment Posting
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

