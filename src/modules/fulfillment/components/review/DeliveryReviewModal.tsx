/**
 * Manager Delivery Review Queue & Decision Modal Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T058
 * @module modules/fulfillment/components/review/DeliveryReviewModal
 */

import React, { useState } from 'react';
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
      setError(err.message || 'Approval failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    setError(null);
    if (!rejectionReasonCode || !rejectionNotes.trim()) {
      setError('A rejection reason code and detailed notes are mandatory.');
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
      setError(err.message || 'Rejection failed.');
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
            Manager Delivery Review
          </DialogTitle>
          <DialogDescription>
            Audit Proof of Delivery for Shipment #{shipment.shipmentNumber}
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
              <span className="text-muted-foreground">Recipient:</span>
              <span className="font-semibold text-foreground">{shipment.recipientName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Destination:</span>
              <span>{shipment.city}, {shipment.street}</span>
            </div>
            {pod?.recordedAt && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Recorded At:</span>
                <span>{new Date(pod.recordedAt).toLocaleString()}</span>
              </div>
            )}
          </div>

          {/* Proof Evidence Grid */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold">Captured Proof Evidence</Label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Photo Evidence */}
              <div className="border rounded-md p-3 text-xs space-y-1 bg-card">
                <div className="font-medium flex items-center gap-1.5 text-muted-foreground">
                  <Camera className="w-3.5 h-3.5 text-primary" /> Delivery Photo
                </div>
                {pod?.photoAssetUrl ? (
                  <img
                    src={pod.photoAssetUrl}
                    alt="POD Photo"
                    className="h-32 w-full object-contain rounded border mt-1"
                  />
                ) : (
                  <div className="h-32 flex items-center justify-center text-muted-foreground border rounded bg-muted/20">
                    No photo captured
                  </div>
                )}
              </div>

              {/* Signature Evidence */}
              <div className="border rounded-md p-3 text-xs space-y-1 bg-card">
                <div className="font-medium flex items-center gap-1.5 text-muted-foreground">
                  <PenTool className="w-3.5 h-3.5 text-primary" /> Recipient Signature
                </div>
                {pod?.signatureAssetUrl ? (
                  <img
                    src={pod.signatureAssetUrl}
                    alt="POD Signature"
                    className="h-32 w-full object-contain rounded border mt-1 bg-white"
                  />
                ) : (
                  <div className="h-32 flex items-center justify-center text-muted-foreground border rounded bg-muted/20">
                    No signature captured
                  </div>
                )}
              </div>
            </div>

            {pod?.deliveryNotes && (
              <div className="p-2.5 bg-muted/30 rounded border text-xs">
                <span className="font-medium">Driver Notes:</span> {pod.deliveryNotes}
              </div>
            )}
          </div>

          {/* Rejection Form Drawer */}
          {isRejecting && (
            <div className="p-3 border rounded-lg bg-destructive/5 border-destructive/20 space-y-3">
              <div className="font-semibold text-xs text-destructive flex items-center gap-1.5">
                <XCircle className="w-4 h-4" /> Reject Delivery Confirmation
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Rejection Reason Code *</Label>
                <select
                  value={rejectionReasonCode}
                  onChange={(e) => setRejectionReasonCode(e.target.value)}
                  className="w-full h-8 px-2 border rounded text-xs bg-background"
                >
                  <option value="PHOTO_INVALID">Photo Invalid / Blurry / Wrong Location</option>
                  <option value="SIGNATURE_ILLEGIBLE">Signature Illegible or Forged</option>
                  <option value="WRONG_RECIPIENT">Unauthorized Recipient</option>
                  <option value="PARCEL_DAMAGED">Reported Damaged by Customer</option>
                  <option value="DISPUTED_DELIVERY">Customer Disputed Delivery</option>
                  <option value="OTHER">Other Operational Discrepancy</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Detailed Rejection Notes *</Label>
                <Input
                  value={rejectionNotes}
                  onChange={(e) => setRejectionNotes(e.target.value)}
                  placeholder="Explain why this delivery outcome was rejected..."
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>

          {isRejecting ? (
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsRejecting(false)}
                disabled={isSubmitting}
              >
                Back
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleReject}
                disabled={isSubmitting || !rejectionNotes.trim()}
              >
                {isSubmitting ? 'Rejecting...' : 'Confirm Rejection'}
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
                <XCircle className="w-3.5 h-3.5 mr-1" /> Reject Delivery
              </Button>
              <Button
                size="sm"
                onClick={handleApprove}
                disabled={isSubmitting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve Delivery
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
