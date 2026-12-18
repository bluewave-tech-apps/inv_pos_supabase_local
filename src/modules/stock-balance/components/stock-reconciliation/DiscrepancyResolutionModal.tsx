/**
 * Discrepancy Resolution & Adjustment Approval Dialog
 * Feature: 007-stock-balance-engine (US8 / T058)
 */

import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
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
import { formatLocaleNumber } from '@/lib/i18n/format';
import { approveReconciliationAdjustmentServerFn } from '../../api/stock-reconciliations.server';
import type { ReconciliationDTO } from '../../types/stock-balance.types';
import { invalidateStockQueries } from '../../utils/invalidate-stock-queries';

interface DiscrepancyResolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  reconciliation: ReconciliationDTO | null;
  readOnly?: boolean;
}

export function DiscrepancyResolutionModal({
  isOpen,
  onClose,
  onSuccess,
  reconciliation,
  readOnly = false,
}: DiscrepancyResolutionModalProps) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [approvalNotes, setApprovalNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setApprovalNotes('');
      setErrorMessage(null);
      setSuccessMessage(null);
    }
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen, reconciliation?.id]);

  if (!reconciliation) return null;

  const discrepantLines = reconciliation.lines.filter((l) => l.hasVariance && !l.isResolved);
  const displayedLines = readOnly ? reconciliation.lines : discrepantLines;

  const fmtQty = (val: number | string) => {
    const num = typeof val === 'string' ? parseFloat(val) : val;
    if (!Number.isFinite(num)) return formatLocaleNumber(0, i18n.language, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
    return formatLocaleNumber(num, i18n.language, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!approvalNotes.trim() || approvalNotes.trim().length < 3) {
      setErrorMessage(
        t(
          'stockBalance.reconciliation.discrepancyModal.validationApprovalNotes',
          'Please provide a mandatory approval justification note.'
        )
      );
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
        t(
          'stockBalance.reconciliation.discrepancyModal.successApproved',
          'Discrepancy adjustment document approved and posted successfully! Stock balances synchronized.'
        )
      );
      closeTimerRef.current = setTimeout(() => {
        onSuccess?.();
        onClose();
        setApprovalNotes('');
      }, 1300);
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          t(
            'stockBalance.reconciliation.discrepancyModal.errorApproveFailed',
            'Failed to approve reconciliation adjustment.'
          )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90dvh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <DialogTitle>
              {readOnly
                ? t('stockBalance.reconciliation.discrepancyModal.readOnlyTitle', 'Reconciliation Audit Details')
                : t('stockBalance.reconciliation.discrepancyModal.title', 'Resolve Stock Discrepancy Variances')}
            </DialogTitle>
          </div>
          <DialogDescription>
            {readOnly
              ? t(
                  'stockBalance.reconciliation.discrepancyModal.readOnlyDescription',
                  'Complete audit snapshot and variance comparison for this reconciliation run.'
                )
              : t(
                  'stockBalance.reconciliation.discrepancyModal.description',
                  'Audit variance lines and authorize a formal STOCK_RECONCILIATION transaction to synchronize physical and perpetual balances.'
                )}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 flex-1 overflow-y-auto pe-1">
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
              <span className="text-muted-foreground">
                {t('stockBalance.reconciliation.discrepancyModal.auditDocument', 'Audit Document:')}
              </span>
              <span className="font-mono font-semibold">{reconciliation.reconciliationNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t('stockBalance.reconciliation.discrepancyModal.warehouse', 'Warehouse:')}
              </span>
              <span className="font-medium">{reconciliation.warehouseName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {readOnly
                  ? t('stockBalance.reconciliation.discrepancyModal.checkedLinesLabel', 'Checked Lines:')
                  : t('stockBalance.reconciliation.discrepancyModal.discrepantLinesLabel', 'Discrepant Lines:')}
              </span>
              <Badge
                className={
                  readOnly && discrepantLines.length === 0
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-xs'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 text-xs'
                }
              >
                {readOnly
                  ? t('stockBalance.reconciliation.discrepancyModal.itemsCheckedBadge', {
                      count: formatLocaleNumber(displayedLines.length, i18n.language),
                    })
                  : t('stockBalance.reconciliation.discrepancyModal.itemsToAdjustBadge', {
                      count: formatLocaleNumber(discrepantLines.length, i18n.language),
                    })}
              </Badge>
            </div>
          </div>

          {!readOnly && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {t(
                  'stockBalance.reconciliation.discrepancyModal.immutabilityNotice',
                  'Direct silent balance modifications are strictly prohibited. An authoritative STOCK_RECONCILIATION transaction will be posted to the immutable ledger with full audit traceability.'
                )}
              </span>
            </div>
          )}

          {/* Discrepancy Table */}
          <div className="border rounded-md overflow-hidden bg-card">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead>{t('stockBalance.reconciliation.discrepancyModal.itemCol', 'Item')}</TableHead>
                  <TableHead className="text-end">
                    {t('stockBalance.reconciliation.discrepancyModal.cachedOnHandCol', 'Cached On-Hand')}
                  </TableHead>
                  <TableHead className="text-end">
                    {t('stockBalance.reconciliation.discrepancyModal.auditedActualCol', 'Audited / Actual')}
                  </TableHead>
                  <TableHead className="text-end">
                    {t('stockBalance.reconciliation.discrepancyModal.adjustmentDeltaCol', 'Adjustment Delta')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayedLines.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-6 text-xs text-muted-foreground">
                      {t(
                        'stockBalance.reconciliation.discrepancyModal.noDiscrepantLines',
                        'No variance lines recorded for this reconciliation run.'
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  displayedLines.map((line) => {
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
                        <TableCell className="text-end font-mono">
                          {fmtQty(line.balanceOnHand)}
                        </TableCell>
                        <TableCell className="text-end font-mono font-medium">
                          {fmtQty(target)}
                        </TableCell>
                        <TableCell className="text-end font-mono font-bold">
                          <span
                            className={
                              delta === 0
                                ? 'text-muted-foreground'
                                : isPositive
                                  ? 'text-emerald-600'
                                  : 'text-rose-600'
                            }
                          >
                            {isPositive ? `+${fmtQty(delta)}` : fmtQty(delta)}
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {!readOnly && (
            <div className="space-y-2">
              <Label htmlFor="approval-notes">
                {t(
                  'stockBalance.reconciliation.discrepancyModal.approvalNotesLabel',
                  'Mandatory Approval Justification Notes'
                )}{' '}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="approval-notes"
                placeholder={t(
                  'stockBalance.reconciliation.discrepancyModal.approvalNotesPlaceholder',
                  'e.g. Discrepancy verified against physical count and authorized for adjustment'
                )}
                value={approvalNotes}
                onChange={(e) => setApprovalNotes(e.target.value)}
                required
                minLength={3}
              />
            </div>
          )}

          <DialogFooter className="pt-2">
            {readOnly ? (
              <Button type="button" variant="outline" onClick={onClose}>
                {t('stockBalance.reconciliation.discrepancyModal.close', 'Close')}
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                  {t('stockBalance.reconciliation.discrepancyModal.cancel', 'Cancel')}
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
                  {t('stockBalance.reconciliation.discrepancyModal.submit', 'Authorize Adjustment Posting')}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

