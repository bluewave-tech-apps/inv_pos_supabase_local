/**
 * Open POS Drawer Session Dialog
 * Feature: 010-transactions-management (US3: T032)
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Banknote, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

interface OpenSessionDialogProps {
  isOpen: boolean;
  terminals: Array<{ id: string; code: string; name: string }>;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirmOpen: (payload: {
    posTerminalId: string;
    openingFloat: string;
    notes?: string;
  }) => Promise<void>;
  defaultTerminalId?: string | null;
  lockTerminalSelection?: boolean;
  currencySymbol?: string;
  errorMessage?: string | null;
}

export function OpenSessionDialog({
  isOpen,
  terminals,
  isSubmitting,
  onClose,
  onConfirmOpen,
  defaultTerminalId,
  lockTerminalSelection = false,
  currencySymbol = '$',
  errorMessage = null,
}: OpenSessionDialogProps) {
  const { t } = useTranslation('pos');
  const [terminalId, setTerminalId] = useState(
    defaultTerminalId || terminals[0]?.id || ''
  );
  const [openingFloat, setOpeningFloat] = useState('100.00');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const preferred = defaultTerminalId || terminals[0]?.id || '';
    if (preferred) {
      setTerminalId(preferred);
    }
    setNotes('');
  }, [isOpen, defaultTerminalId, terminals]);

  if (!isOpen) return null;

  const parsedFloat = Number(openingFloat);
  const isValidFloat =
    openingFloat.trim() !== '' && !Number.isNaN(parsedFloat) && parsedFloat >= 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="open-pos-session-title"
    >
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="border-b">
          <CardTitle
            id="open-pos-session-title"
            className="text-base flex items-center gap-2"
          >
            <Banknote className="w-5 h-5 text-primary" />
            {t('registerOps.openSession.title')}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 space-y-4">
          {errorMessage && (
            <div className="p-2.5 rounded-md border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label className="text-xs font-medium block mb-1">
              {t('registerOps.openSession.terminalLabel')}
            </label>
            <select
              value={terminalId}
              disabled={lockTerminalSelection || isSubmitting}
              onChange={(e) => setTerminalId(e.target.value)}
              className="w-full h-9 rounded-md border bg-background px-3 text-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="">{t('registerOps.openSession.selectTerminal')}</option>
              {terminals.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.code} — {term.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">
              {t('registerOps.openSession.openingFloatLabel', {
                currency: currencySymbol.trim() || '$',
              })}
            </label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={openingFloat}
              onChange={(e) => setOpeningFloat(e.target.value)}
              className="h-9 text-xs font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">
              {t('registerOps.openSession.notesLabel')}
            </label>
            <Input
              placeholder={t('registerOps.openSession.notesPlaceholder')}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('registerOps.openSession.cancel')}
            </Button>
            <Button
              disabled={isSubmitting || !terminalId || !isValidFloat}
              onClick={() =>
                onConfirmOpen({
                  posTerminalId: terminalId,
                  openingFloat,
                  notes: notes.trim() || undefined,
                })
              }
            >
              <Play className="w-4 h-4 me-1.5" />
              {isSubmitting
                ? t('registerOps.openSession.openingButton')
                : t('registerOps.openSession.openButton')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

