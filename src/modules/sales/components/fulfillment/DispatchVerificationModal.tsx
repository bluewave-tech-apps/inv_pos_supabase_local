/**
 * Goods Issue Dispatch Confirmation Modal
 * Feature: 016-sales-management (T038)
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface DispatchVerificationModalProps {
  open: boolean;
  fulfillmentNumber: string;
  isBusy?: boolean;
  onClose: () => void;
  onConfirmDispatch: (notes: string) => Promise<void>;
}

export function DispatchVerificationModal({
  open,
  fulfillmentNumber,
  isBusy,
  onClose,
  onConfirmDispatch,
}: DispatchVerificationModalProps) {
  const { t } = useTranslation('sales');
  const [notes, setNotes] = useState('');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Truck className="w-5 h-5 text-primary" />
            {t('fulfillment.dispatchModal.title', { fulfillmentNumber })}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t('fulfillment.dispatchModal.description')}
          </p>
          <Input
            placeholder={t('fulfillment.dispatchModal.notesPlaceholder')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={onClose} disabled={isBusy}>
              {t('common.cancel')}
            </Button>
            <Button
              size="sm"
              disabled={isBusy}
              onClick={async () => {
                await onConfirmDispatch(notes);
                onClose();
              }}
            >
              {t('fulfillment.dispatchModal.confirmDispatch')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
