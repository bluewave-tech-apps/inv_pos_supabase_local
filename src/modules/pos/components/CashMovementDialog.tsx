/**
 * POS Drawer Cash Movement (Cash-In / Cash-Out) Dialog
 * Feature: 010-transactions-management (US3: T032)
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

interface CashMovementDialogProps {
  isOpen: boolean;
  sessionId: string | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirmMovement: (payload: {
    posSessionId: string;
    movementType: 'CASH_IN' | 'CASH_OUT';
    amount: string;
    reason: string;
  }) => Promise<void>;
}

export function CashMovementDialog({
  isOpen,
  sessionId,
  isSubmitting,
  onClose,
  onConfirmMovement,
}: CashMovementDialogProps) {
  const { t } = useTranslation('pos');
  const [movementType, setMovementType] = useState<'CASH_IN' | 'CASH_OUT'>('CASH_OUT');
  const [amount, setAmount] = useState('20.00');
  const [reason, setReason] = useState('');

  if (!isOpen || !sessionId) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="border-b">
          <CardTitle className="text-base flex items-center gap-2">
            <ArrowUpDown className="w-5 h-5 text-primary" />
            {t('registerOps.cashMovement.title', { sessionId })}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1">
              {t('registerOps.cashMovement.typeLabel')}
            </label>
            <select
              value={movementType}
              onChange={(e) => setMovementType(e.target.value as 'CASH_IN' | 'CASH_OUT')}
              className="w-full h-9 rounded-md border bg-background px-3 text-xs"
            >
              <option value="CASH_OUT">{t('registerOps.cashMovement.cashOutOption')}</option>
              <option value="CASH_IN">{t('registerOps.cashMovement.cashInOption')}</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">
              {t('registerOps.cashMovement.amountLabel')}
            </label>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-9 text-xs font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">
              {t('registerOps.cashMovement.reasonLabel')}
            </label>
            <Input
              placeholder={t('registerOps.cashMovement.reasonPlaceholder')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('registerOps.cashMovement.cancel')}
            </Button>
            <Button
              disabled={isSubmitting || reason.trim().length < 3}
              onClick={() =>
                onConfirmMovement({
                  posSessionId: sessionId,
                  movementType,
                  amount,
                  reason,
                })
              }
            >
              {isSubmitting
                ? t('registerOps.cashMovement.saving')
                : t('registerOps.cashMovement.recordButton')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

