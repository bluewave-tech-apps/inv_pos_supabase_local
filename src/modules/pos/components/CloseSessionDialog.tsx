/**
 * Close POS Drawer Session & Denomination Count Dialog
 * Feature: 010-transactions-management (US3: T032)
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Decimal from 'decimal.js';
import { Calculator, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const DENOMINATIONS = ['100', '50', '20', '10', '5', '1', '0.50', '0.25'];

interface CloseSessionDialogProps {
  isOpen: boolean;
  session: {
    id: string;
    terminalCode: string;
    expectedCash: string;
  } | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirmClose: (payload: {
    posSessionId: string;
    actualCash: string;
    cashDenominations?: Record<string, number>;
    closingNotes?: string;
  }) => Promise<void>;
}

export function CloseSessionDialog({
  isOpen,
  session,
  isSubmitting,
  onClose,
  onConfirmClose,
}: CloseSessionDialogProps) {
  const { t } = useTranslation('pos');
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [manualActualCash, setManualActualCash] = useState('');
  const [closingNotes, setClosingNotes] = useState('');

  if (!session) return null;

  const denomSum = Object.entries(counts).reduce((acc, [denom, cnt]) => {
    if (!cnt || cnt <= 0) return acc;
    return acc.plus(new Decimal(denom).times(cnt));
  }, new Decimal(0));

  const effectiveActual =
    manualActualCash.trim() !== ''
      ? new Decimal(manualActualCash || '0')
      : denomSum;

  const expected = new Decimal(session.expectedCash || '0');
  const variance = effectiveActual.minus(expected);

  return (
    <Dialog open={isOpen} onOpenChange={(nextOpen) => { if (!nextOpen && !isSubmitting) onClose(); }}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg max-h-[90dvh] overflow-y-auto p-5">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="text-base flex items-center gap-2">
            <Calculator className="w-5 h-5 text-primary-text" aria-hidden="true" />
            <span>
              {t('registerOps.closeSession.title', {
                sessionId: session.id,
                terminalCode: session.terminalCode,
              })}
            </span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t('registerOps.closeSession.expectedDrawerCash')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DENOMINATIONS.map((denom) => {
              const inputId = `close-denom-${denom}`;
              return (
                <div key={denom} className="p-2 rounded border border-border bg-muted/20">
                  <label htmlFor={inputId} className="text-[11px] font-mono text-muted-foreground block">
                    ${denom} ×
                  </label>
                  <Input
                    id={inputId}
                    type="number"
                    min="0"
                    step="1"
                    value={counts[denom] || ''}
                    onChange={(e) =>
                      setCounts((prev) => ({
                        ...prev,
                        [denom]: Math.max(0, parseInt(e.target.value || '0', 10)),
                      }))
                    }
                    className="h-8 text-xs mt-1"
                  />
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="close-manual-cash" className="text-xs font-medium block">
              {t('registerOps.closeSession.overrideLabel')}
            </label>
            <Input
              id="close-manual-cash"
              type="number"
              min="0"
              step="0.01"
              placeholder={denomSum.toFixed(2)}
              value={manualActualCash}
              onChange={(e) => setManualActualCash(e.target.value)}
              className="font-mono"
            />
          </div>

          <div aria-live="polite" className="p-3 rounded-lg bg-muted/40 space-y-1 text-xs">
            <div className="flex justify-between">
              <span>{t('registerOps.closeSession.expectedDrawerCash')}</span>
              <span className="font-mono font-semibold">${expected.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('registerOps.closeSession.actualCountedCash')}</span>
              <span className="font-mono font-semibold">${effectiveActual.toFixed(2)}</span>
            </div>
            <div
              className={`flex justify-between font-bold pt-1 border-t border-border ${
                variance.isNegative()
                  ? 'text-[var(--status-rose-text)]'
                  : variance.greaterThan(0)
                    ? 'text-[var(--status-amber-text)]'
                    : 'text-[var(--status-emerald-text)]'
              }`}
            >
              <span>{t('registerOps.closeSession.varianceLabel')}</span>
              <span className="font-mono">${variance.toFixed(2)}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="close-session-notes" className="text-xs font-medium block">
              {t('registerOps.closeSession.closingNotesLabel')}
            </label>
            <Input
              id="close-session-notes"
              placeholder={t('registerOps.closeSession.closingNotesPlaceholder')}
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="pt-3 border-t border-border">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t('registerOps.closeSession.cancel')}
          </Button>
          <Button
            disabled={isSubmitting}
            onClick={() =>
              onConfirmClose({
                posSessionId: session.id,
                actualCash: effectiveActual.toFixed(4),
                cashDenominations:
                  manualActualCash.trim() === '' && Object.keys(counts).length > 0
                    ? counts
                    : undefined,
                closingNotes: closingNotes || undefined,
              })
            }
          >
            <Lock className="w-4 h-4 me-1.5" aria-hidden="true" />
            {isSubmitting
              ? t('registerOps.closeSession.closingShift')
              : t('registerOps.closeSession.submitButton')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
