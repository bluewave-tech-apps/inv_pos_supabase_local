/**
 * Proof of Delivery Capture & View Modal Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T057
 * @module modules/fulfillment/components/review/ProofOfDeliveryModal
 */

import React, { useState, useRef } from 'react';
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
import {
  FileCheck2,
  Camera,
  PenTool,
  ShieldCheck,
  CheckCircle,
  AlertCircle,
  KeyRound,
  RotateCcw,
} from 'lucide-react';
import type { SubmitProofOfDeliveryRequest } from '../../schemas/delivery-pod-review.schema';

interface ProofOfDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  shipmentId: string;
  shipmentNumber: string;
  recipientDefaultName?: string;
  existingPod?: {
    recipientName?: string | null;
    signatureAssetUrl?: string | null;
    photoAssetUrl?: string | null;
    otpCode?: string | null;
    isManualConfirmed?: boolean;
    deliveryNotes?: string | null;
  } | null;
  readOnly?: boolean;
  onSubmit?: (data: SubmitProofOfDeliveryRequest) => Promise<void>;
}

export const ProofOfDeliveryModal: React.FC<ProofOfDeliveryModalProps> = ({
  isOpen,
  onClose,
  shipmentId,
  shipmentNumber,
  recipientDefaultName = '',
  existingPod,
  readOnly = false,
  onSubmit,
}) => {
  const { t } = useTranslation('fulfillment');
  const [recipientName, setRecipientName] = useState(
    existingPod?.recipientName || recipientDefaultName
  );
  const [otpCode, setOtpCode] = useState(existingPod?.otpCode || '');
  const [photoUrl, setPhotoUrl] = useState<string | null>(existingPod?.photoAssetUrl || null);
  const [signatureUrl, setSignatureUrl] = useState<string | null>(
    existingPod?.signatureAssetUrl || null
  );
  const [isManualConfirmed, setIsManualConfirmed] = useState(
    existingPod?.isManualConfirmed ?? false
  );
  const [deliveryNotes, setDeliveryNotes] = useState(existingPod?.deliveryNotes || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Simple canvas signature pad simulation
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  if (!isOpen) return null;

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    setIsDrawing(true);
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || readOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      setSignatureUrl(canvas.toDataURL('image/png'));
    }
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setSignatureUrl(null);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setPhotoUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    try {
      setIsSubmitting(true);
      if (onSubmit) {
        await onSubmit({
          companyId: '1',
          shipmentId,
          recipientName: recipientName.trim() || null,
          signatureAssetUrl: signatureUrl,
          photoAssetUrl: photoUrl,
          otpCode: otpCode.trim() || null,
          isManualConfirmed,
          deliveryNotes: deliveryNotes.trim() || null,
        });
      }
      onClose();
    } catch (err: any) {
      setError(err.message || t('components.podModal.submitError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-primary" />
            {readOnly
              ? t('components.podModal.titleReadOnly')
              : t('components.podModal.titleEdit')}
          </DialogTitle>
          <DialogDescription>
            {t('components.podModal.description', { shipmentNumber })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {error && (
            <div className="p-3 bg-destructive/10 text-destructive text-xs rounded-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Recipient Name */}
          <div className="space-y-1">
            <Label className="text-xs font-semibold">
              {t('components.podModal.recipientNameLabel')}
            </Label>
            <Input
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              disabled={readOnly}
              placeholder={t('components.podModal.recipientNamePlaceholder')}
              className="h-9 text-xs"
            />
          </div>

          {/* OTP Verification */}
          <div className="space-y-1">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-muted-foreground" />
              {t('components.podModal.otpLabel')}
            </Label>
            <Input
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.toUpperCase())}
              disabled={readOnly}
              placeholder={t('components.podModal.otpPlaceholder')}
              className="h-9 text-xs font-mono tracking-widest uppercase"
              dir="ltr"
              maxLength={10}
            />
          </div>

          {/* Signature Pad */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <PenTool className="w-3.5 h-3.5 text-muted-foreground" />
                {t('components.podModal.signatureLabel')}
              </Label>
              {!readOnly && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearSignature}
                  className="h-6 text-[11px] text-muted-foreground"
                >
                  <RotateCcw className="w-3 h-3 me-1" /> {t('components.podModal.clearBtn')}
                </Button>
              )}
            </div>
            {readOnly && existingPod?.signatureAssetUrl ? (
              <div className="p-2 border rounded-md bg-muted/20 flex items-center justify-center">
                <img
                  src={existingPod.signatureAssetUrl}
                  alt={t('components.podModal.signatureAlt')}
                  className="max-h-32 object-contain"
                />
              </div>
            ) : (
              <div className="border rounded-md bg-white p-1">
                <canvas
                  ref={canvasRef}
                  width={450}
                  height={120}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  className="w-full h-28 touch-none cursor-crosshair bg-white"
                />
              </div>
            )}
          </div>

          {/* Photo Capture / Upload */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-muted-foreground" />
              {t('components.podModal.photoLabel')}
            </Label>
            {photoUrl ? (
              <div className="relative border rounded-md p-2 bg-muted/20 text-center">
                <img
                  src={photoUrl}
                  alt={t('components.podModal.photoAlt')}
                  className="max-h-40 mx-auto rounded object-contain"
                />
                {!readOnly && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setPhotoUrl(null)}
                    className="mt-2 text-xs h-7"
                  >
                    {t('components.podModal.changePhotoBtn')}
                  </Button>
                )}
              </div>
            ) : !readOnly ? (
              <div className="border border-dashed rounded-md p-4 text-center">
                <Input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="text-xs h-9 cursor-pointer"
                />
                <span className="text-[11px] text-muted-foreground block mt-1">
                  {t('components.podModal.photoUploadHint')}
                </span>
              </div>
            ) : (
              <div className="text-xs text-muted-foreground italic">
                {t('components.podModal.noPhotoRecorded')}
              </div>
            )}
          </div>

          {/* Manual Confirmation Checkbox */}
          {!readOnly && (
            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="manualConfirmed"
                checked={isManualConfirmed}
                onChange={(e) => setIsManualConfirmed(e.target.checked)}
                className="rounded border-gray-300 text-primary focus:ring-primary"
              />
              <Label htmlFor="manualConfirmed" className="text-xs text-muted-foreground">
                {t('components.podModal.manualConfirmLabel')}
              </Label>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1">
            <Label className="text-xs font-medium">
              {t('components.podModal.remarksLabel')}
            </Label>
            <Input
              value={deliveryNotes}
              onChange={(e) => setDeliveryNotes(e.target.value)}
              disabled={readOnly}
              placeholder={t('components.podModal.remarksPlaceholder')}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            {readOnly ? t('common.close') : t('common.cancel')}
          </Button>
          {!readOnly && (
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <ShieldCheck className="w-4 h-4 me-1.5" />
              {isSubmitting
                ? t('components.podModal.submitting')
                : t('components.podModal.confirmDeliveryBtn')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
