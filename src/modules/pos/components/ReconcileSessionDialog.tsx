/**
 * POS Session Reconciliation Confirmation Dialog
 * Feature: 010-transactions-management
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export interface ReconcileSessionTarget {
  id: string;
  terminalCode: string;
  terminalName: string;
  cashierName: string;
  status: string;
  expectedCash: string;
  actualCash: string | null;
  cashVariance: string | null;
  requiresManagerSignOff: boolean;
}

export interface ReconcileSessionDialogProps {
  isOpen: boolean;
  session: ReconcileSessionTarget | null;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirmReconcile: (payload: {
    posSessionId: string;
    notes?: string;
  }) => Promise<void>;
}

/**
 * Prompts a store manager to review drawer totals and submit reconciliation sign-off.
 */
export function ReconcileSessionDialog({
  isOpen,
  session,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirmReconcile,
}: ReconcileSessionDialogProps) {
  const { t } = useTranslation('pos');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (isOpen) {
      setNotes('');
    }
  }, [session?.id, isOpen]);

  const varianceNum = session?.cashVariance ? Number(session.cashVariance) : 0;
  const varianceColorClass =
    varianceNum < 0
      ? 'text-destructive'
      : varianceNum > 0
        ? 'text-amber-600'
        : 'text-emerald-600';

  return (
    <Dialog
      open={isOpen && Boolean(session)}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) {
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-primary" />
            {t('cartOps.reconcileSession.title', { sessionId: session?.id ?? '' })}
          </DialogTitle>
          <DialogDescription>
            {t('cartOps.reconcileSession.description')}
          </DialogDescription>
        </DialogHeader>

        {session && (
          <div className="space-y-4 py-2">
            <div className="rounded-md border border-border bg-muted/30 p-3 text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">{t('cartOps.reconcileSession.terminalLabel')}</span>
                <span className="font-medium">
                  {session.terminalCode} — {session.terminalName}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">{t('cartOps.reconcileSession.cashierLabel')}</span>
                <span className="font-medium">{session.cashierName || '—'}</span>
              </div>
              <div className="flex justify-between gap-2 pt-1 border-t border-border">
                <span className="text-muted-foreground">{t('cartOps.reconcileSession.expectedCashLabel')}</span>
                <span className="font-mono font-semibold">
                  ${Number(session.expectedCash).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">{t('cartOps.reconcileSession.actualCashLabel')}</span>
                <span className="font-mono font-semibold">
                  {session.actualCash !== null ? `$${Number(session.actualCash).toFixed(2)}` : '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-1 border-t border-border font-bold">
                <span>{t('cartOps.reconcileSession.cashVarianceLabel')}</span>
                <span className={`font-mono ${varianceColorClass}`}>
                  {session.cashVariance !== null
                    ? `${varianceNum > 0 ? '+' : ''}$${varianceNum.toFixed(2)}`
                    : '$0.00'}
                </span>
              </div>
            </div>

            {session.requiresManagerSignOff && (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  {t('cartOps.reconcileSession.sodNotice')}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="reconcile-manager-notes">
                {t('cartOps.reconcileSession.notesLabel')}
              </Label>
              <Textarea
                id="reconcile-manager-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('cartOps.reconcileSession.notesPlaceholder')}
                rows={3}
                maxLength={500}
                disabled={isSubmitting}
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {errorMessage}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t('cartOps.reconcileSession.cancel')}
          </Button>
          <Button
            disabled={isSubmitting || !session}
            onClick={() => {
              if (!session) return;
              void onConfirmReconcile({
                posSessionId: session.id,
                notes: notes.trim() || undefined,
              }).catch(() => {
                // Error state is handled by the parent mutation onError callback.
              });
            }}
          >
            <CheckCircle2 className="me-1.5 h-4 w-4" />
            {isSubmitting
              ? t('cartOps.reconcileSession.reconciling')
              : t('cartOps.reconcileSession.confirmButton')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
