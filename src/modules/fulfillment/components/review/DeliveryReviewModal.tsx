/**
 * Manager Delivery Review Queue & Decision Modal Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T058
 * @module modules/fulfillment/components/review/DeliveryReviewModal
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime } from '@/lib/i18n/format';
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
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileCheck2,
  Camera,
  PenTool,
} from 'lucide-react';

interface PendingReviewShipment {
  id: string;
  shipmentNumber: string;
  fulfillmentNumber?: string;
  recipientName: string;
  city: string;
  street: string;
  proofOfDelivery?: {
    recipientName?: string | null;
    signatureAssetUrl?: string | null;
    photoAssetUrl?: string | null;
    otpCode?: string | null;
    isManualConfirmed?: boolean;
    deliveryNotes?: string | null;
    recordedAt?: string;
  } | null;
}

interface DeliveryReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  shipment: PendingReviewShipment | null;
  onApprove: (shipmentId: string) => Promise<void>;
  onReject: (params: {
    shipmentId: string;
    rejectionReasonCode: string;
    rejectionNotes: string;
  }) => Promise<void>;
}

export const DeliveryReviewModal: React.FC<DeliveryReviewModalProps> = ({
  isOpen,
  onClose,
  shipment,
  onApprove,
  onReject,
}) => {
  const { t, i18n } = useTranslation('fulfillment');
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectionReasonCode, setRejectionReasonCode] = useState('PHOTO_INVALID');
  const [rejectionNotes, setRejectionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !shipment) return null;

  const pod = shipment.proofOfDelivery;

  const handleApprove = async () => {
    setError(null);
    try {
      setIsSubmitting(true);
      await onApprove(shipment.id);
      onClose();
    } catch (err: any) {
      setError(err.message || t('components.reviewModal.errors.approvalFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    setError(null);
    if (!rejectionReasonCode || !rejectionNotes.trim()) {
      setError(t('components.reviewModal.errors.reasonAndNotesRequired'));
      return;
    }

    try {
      setIsSubmitting(true);
      await onReject({
        shipmentId: shipment.id,
        rejectionReasonCode,
        rejectionNotes: rejectionNotes.trim(),
      });
      setIsRejecting(false);
      setRejectionNotes('');
      onClose();
    } catch (err: any) {
      setError(err.message || t('components.reviewModal.errors.rejectionFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-purple-600" />
            {t('components.reviewModal.title')}
          </DialogTitle>
          <DialogDescription>
            {t('components.reviewModal.description', {
              shipmentNumber: shipment.shipmentNumber,
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {error && (
            <div className="p-3 bg-destructive/10 text-destructive text-xs rounded-md flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Delivery & Destination Meta */}
          <div className="p-3 bg-muted/40 rounded-lg text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t('components.reviewModal.recipientLabel')}
              </span>
              <span className="font-semibold text-foreground">{shipment.recipientName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t('components.reviewModal.destinationLabel')}
              </span>
              <span>{shipment.city}, {shipment.street}</span>
            </div>
            {pod?.recordedAt && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t('components.reviewModal.recordedAtLabel')}
                </span>
                <span>{formatLocaleDateTime(pod.recordedAt, i18n.language)}</span>
              </div>
            )}
          </div>

          {/* Proof Evidence Grid */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold">
              {t('components.reviewModal.evidenceTitle')}
            </Label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Photo Evidence */}
              <div className="border rounded-md p-3 text-xs space-y-1 bg-card">
                <div className="font-medium flex items-center gap-1.5 text-muted-foreground">
                  <Camera className="w-3.5 h-3.5 text-primary" />{' '}
                  {t('components.reviewModal.deliveryPhoto')}
                </div>
                {pod?.photoAssetUrl ? (
                  <img
                    src={pod.photoAssetUrl}
                    alt={t('components.reviewModal.photoAlt')}
                    className="h-32 w-full object-contain rounded border mt-1"
                  />
                ) : (
                  <div className="h-32 flex items-center justify-center text-muted-foreground border rounded bg-muted/20">
                    {t('components.reviewModal.noPhoto')}
                  </div>
                )}
              </div>

              {/* Signature Evidence */}
              <div className="border rounded-md p-3 text-xs space-y-1 bg-card">
                <div className="font-medium flex items-center gap-1.5 text-muted-foreground">
                  <PenTool className="w-3.5 h-3.5 text-primary" />{' '}
                  {t('components.reviewModal.recipientSignature')}
                </div>
                {pod?.signatureAssetUrl ? (
                  <img
                    src={pod.signatureAssetUrl}
                    alt={t('components.reviewModal.signatureAlt')}
                    className="h-32 w-full object-contain rounded border mt-1 bg-white"
                  />
                ) : (
                  <div className="h-32 flex items-center justify-center text-muted-foreground border rounded bg-muted/20">
                    {t('components.reviewModal.noSignature')}
                  </div>
                )}
              </div>
            </div>

            {pod?.deliveryNotes && (
              <div className="p-2.5 bg-muted/30 rounded border text-xs">
                <span className="font-medium">
                  {t('components.reviewModal.driverNotesLabel')}
                </span>{' '}
                {pod.deliveryNotes}
              </div>
            )}
          </div>

          {/* Rejection Form Drawer */}
          {isRejecting && (
            <div className="p-3 border rounded-lg bg-destructive/5 border-destructive/20 space-y-3">
              <div className="font-semibold text-xs text-destructive flex items-center gap-1.5">
                <XCircle className="w-4 h-4" /> {t('components.reviewModal.rejectTitle')}
              </div>

              <div className="space-y-1">
                <Label className="text-xs">{t('components.reviewModal.reasonCodeLabel')}</Label>
                <select
                  value={rejectionReasonCode}
                  onChange={(e) => setRejectionReasonCode(e.target.value)}
                  className="w-full h-8 px-2 border rounded text-xs bg-background"
                >
                  <option value="PHOTO_INVALID">
                    {t('components.reviewModal.reasons.photoInvalid')}
                  </option>
                  <option value="SIGNATURE_ILLEGIBLE">
                    {t('components.reviewModal.reasons.signatureIllegible')}
                  </option>
                  <option value="WRONG_RECIPIENT">
                    {t('components.reviewModal.reasons.wrongRecipient')}
                  </option>
                  <option value="PARCEL_DAMAGED">
                    {t('components.reviewModal.reasons.parcelDamaged')}
                  </option>
                  <option value="DISPUTED_DELIVERY">
                    {t('components.reviewModal.reasons.disputedDelivery')}
                  </option>
                  <option value="OTHER">{t('components.reviewModal.reasons.other')}</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">
                  {t('components.reviewModal.rejectionNotesLabel')}
                </Label>
                <Input
                  value={rejectionNotes}
                  onChange={(e) => setRejectionNotes(e.target.value)}
                  placeholder={t('components.reviewModal.rejectionNotesPlaceholder')}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>

          {isRejecting ? (
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsRejecting(false)}
                disabled={isSubmitting}
              >
                {t('common.back')}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleReject}
                disabled={isSubmitting || !rejectionNotes.trim()}
              >
                {isSubmitting
                  ? t('components.reviewModal.rejectingBtn')
                  : t('components.reviewModal.confirmRejectionBtn')}
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsRejecting(true)}
                disabled={isSubmitting}
                className="text-destructive border-destructive/30 hover:bg-destructive/10"
              >
                <XCircle className="w-3.5 h-3.5 me-1" />{' '}
                {t('components.reviewModal.rejectDeliveryBtn')}
              </Button>
              <Button
                size="sm"
                onClick={handleApprove}
                disabled={isSubmitting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5 me-1" />{' '}
                {t('components.reviewModal.approveDeliveryBtn')}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
