/**
 * POS Drawer Cash Movement (Cash-In / Cash-Out) Dialog
 * Feature: 010-transactions-management (US3: T032)
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpDown } from 'lucide-react';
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

  if (!sessionId) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(nextOpen) => { if (!nextOpen && !isSubmitting) onClose(); }}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md p-5">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="text-base flex items-center gap-2">
            <ArrowUpDown className="w-5 h-5 text-primary-text" aria-hidden="true" />
            <span>{t('registerOps.cashMovement.title', { sessionId })}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t('registerOps.cashMovement.typeLabel')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="cash-movement-type" className="text-xs font-medium block">
              {t('registerOps.cashMovement.typeLabel')}
            </label>
            <select
              id="cash-movement-type"
              value={movementType}
              onChange={(e) => setMovementType(e.target.value as 'CASH_IN' | 'CASH_OUT')}
              className="w-full h-(--control-h) rounded-[8px] border border-input bg-card px-3 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="CASH_OUT">{t('registerOps.cashMovement.cashOutOption')}</option>
              <option value="CASH_IN">{t('registerOps.cashMovement.cashInOption')}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cash-movement-amount" className="text-xs font-medium block">
              {t('registerOps.cashMovement.amountLabel')}
            </label>
            <Input
              id="cash-movement-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cash-movement-reason" className="text-xs font-medium block">
              {t('registerOps.cashMovement.reasonLabel')}
            </label>
            <Input
              id="cash-movement-reason"
              placeholder={t('registerOps.cashMovement.reasonPlaceholder')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="pt-3 border-t border-border">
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
