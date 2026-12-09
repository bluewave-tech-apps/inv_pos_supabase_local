/**
 * Customer Pickup Verification Dialog Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T043
 * @module modules/fulfillment/components/shipments/CustomerPickupVerificationModal
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { Store, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import type { ShipmentRow } from './ShipmentsTable';

interface CustomerPickupVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  shipment: ShipmentRow | null;
  onConfirmPickup: (params: {
    shipmentId: string;
    pickupVerificationCode: string;
    recipientIdDocument?: string;
    handoverNotes?: string;
  }) => Promise<void>;
}

export const CustomerPickupVerificationModal: React.FC<CustomerPickupVerificationModalProps> = ({
  isOpen,
  onClose,
  shipment,
  onConfirmPickup,
}) => {
  const { t } = useTranslation('fulfillment');
  const [verificationCode, setVerificationCode] = useState('');
  const [recipientIdDocument, setRecipientIdDocument] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!shipment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!verificationCode.trim()) {
      setErrorMessage(t('components.pickupModal.errors.codeRequired'));
      return;
    }

    try {
      setIsSubmitting(true);
      await onConfirmPickup({
        shipmentId: shipment.id,
        pickupVerificationCode: verificationCode.trim().toUpperCase(),
        recipientIdDocument: recipientIdDocument.trim() || undefined,
        handoverNotes: handoverNotes.trim() || undefined,
      });
      setVerificationCode('');
      setRecipientIdDocument('');
      setHandoverNotes('');
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || t('components.pickupModal.errors.verifyFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Store className="w-5 h-5 text-emerald-600" />
            {t('components.pickupModal.title')}
          </DialogTitle>
          <DialogDescription>
            {t('components.pickupModal.description')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-3 bg-muted/50 rounded-lg text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t('components.pickupModal.shipmentLabel')}
              </span>
              <span className="font-mono font-medium" dir="ltr">
                {shipment.shipmentNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t('components.pickupModal.fulfillmentRefLabel')}
              </span>
              <span className="font-mono" dir="ltr">
                {shipment.fulfillmentNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t('components.pickupModal.customerLabel')}
              </span>
              <span className="font-medium">{shipment.recipientName}</span>
            </div>
          </div>

          {errorMessage && (
            <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="verificationCode" className="text-sm font-semibold">
              {t('components.pickupModal.codeLabel')}
            </Label>
            <Input
              id="verificationCode"
              placeholder={t('components.pickupModal.codePlaceholder')}
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value.toUpperCase())}
              className="font-mono text-center text-lg tracking-widest font-bold uppercase h-12"
              dir="ltr"
              maxLength={12}
              required
              autoFocus
            />
            <p className="text-xs text-muted-foreground text-center">
              {t('components.pickupModal.codeHint')}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="recipientId">{t('components.pickupModal.idDocLabel')}</Label>
            <Input
              id="recipientId"
              placeholder={t('components.pickupModal.idDocPlaceholder')}
              value={recipientIdDocument}
              onChange={(e) => setRecipientIdDocument(e.target.value)}
              className="text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="handoverNotes">{t('components.pickupModal.notesLabel')}</Label>
            <Input
              id="handoverNotes"
              placeholder={t('components.pickupModal.notesPlaceholder')}
              value={handoverNotes}
              onChange={(e) => setHandoverNotes(e.target.value)}
              className="text-sm"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !verificationCode.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <ShieldCheck className="w-4 h-4 me-1.5" />
              {isSubmitting
                ? t('components.pickupModal.submitting')
                : t('components.pickupModal.confirmBtn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
