/**
 * Goods Issue Dispatch Confirmation Modal
 * Feature: 016-sales-management (T038)
 */

import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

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
  const notesId = useId();

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && !isBusy && onClose()}>
      <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Truck className="w-5 h-5 text-primary" aria-hidden="true" />
            {t('fulfillment.dispatchModal.title', { fulfillmentNumber })}
          </DialogTitle>
          <DialogDescription>
            {t('fulfillment.dispatchModal.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          <Label htmlFor={notesId}>
            {t('fulfillment.dispatchModal.notesLabel', 'Dispatch Notes')}
          </Label>
          <Input
            id={notesId}
            placeholder={t('fulfillment.dispatchModal.notesPlaceholder')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isBusy}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isBusy}
            isLoading={isBusy}
            onClick={async () => {
              await onConfirmDispatch(notes);
              onClose();
            }}
          >
            {t('fulfillment.dispatchModal.confirmDispatch')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
