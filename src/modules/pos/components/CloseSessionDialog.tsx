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
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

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

  if (!isOpen || !session) return null;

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
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <Card className="w-full max-w-lg shadow-xl">
        <CardHeader className="border-b">
          <CardTitle className="text-base flex items-center gap-2">
            <Calculator className="w-5 h-5 text-primary" />
            {t('registerOps.closeSession.title', {
              sessionId: session.id,
              terminalCode: session.terminalCode,
            })}
          </CardTitle>
        </CardHeader>

        <CardContent className="p-4 space-y-4">
          <div className="grid grid-cols-4 gap-2">
            {DENOMINATIONS.map((denom) => (
              <div key={denom} className="p-2 rounded border bg-muted/20">
                <label className="text-[11px] font-mono text-muted-foreground block">
                  ${denom} ×
                </label>
                <Input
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
                  className="h-7 text-xs mt-1"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">
              {t('registerOps.closeSession.overrideLabel')}
            </label>
            <Input
              type="number"
              min="0"
              step="0.01"
              placeholder={denomSum.toFixed(2)}
              value={manualActualCash}
              onChange={(e) => setManualActualCash(e.target.value)}
              className="h-9 text-xs font-mono"
            />
          </div>

          <div className="p-3 rounded-lg bg-muted/40 space-y-1 text-xs">
            <div className="flex justify-between">
              <span>{t('registerOps.closeSession.expectedDrawerCash')}</span>
              <span className="font-mono font-semibold">${expected.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('registerOps.closeSession.actualCountedCash')}</span>
              <span className="font-mono font-semibold">${effectiveActual.toFixed(2)}</span>
            </div>
            <div
              className={`flex justify-between font-bold pt-1 border-t ${
                variance.isNegative()
                  ? 'text-destructive'
                  : variance.greaterThan(0)
                    ? 'text-amber-600'
                    : 'text-emerald-600'
              }`}
            >
              <span>{t('registerOps.closeSession.varianceLabel')}</span>
              <span className="font-mono">${variance.toFixed(2)}</span>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">
              {t('registerOps.closeSession.closingNotesLabel')}
            </label>
            <Input
              placeholder={t('registerOps.closeSession.closingNotesPlaceholder')}
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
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
              <Lock className="w-4 h-4 me-1.5" />
              {isSubmitting
                ? t('registerOps.closeSession.closingShift')
                : t('registerOps.closeSession.submitButton')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

